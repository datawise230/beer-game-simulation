// Game Configuration
const HOLDING_COST = 1; // $1 per unit per week
const BACKORDER_COST = 2; // $2 per unit per week
const SETUP_INVENTORY = 12;
const SETUP_INCOMING = 4; // initially 4 units arriving each week

// State
let currentWeek = 1;
let totalChainCost = 0;

// Nodes: 0: Retailer, 1: Wholesaler, 2: Distributor, 3: Factory
const nodes = [
    {
        name: "Retailer",
        id: "retailer",
        inventory: SETUP_INVENTORY,
        backlog: 0,
        shipmentsInTransit: [SETUP_INCOMING, SETUP_INCOMING], // [arriving next week, arriving in 2 weeks]
        incomingOrder: 0, // Demand from customer
        cost: 0
    },
    {
        name: "Wholesaler",
        id: "wholesaler",
        inventory: SETUP_INVENTORY,
        backlog: 0,
        shipmentsInTransit: [SETUP_INCOMING, SETUP_INCOMING],
        incomingOrder: 0, // Order from Retailer
        cost: 0
    },
    {
        name: "Distributor",
        id: "distributor",
        inventory: SETUP_INVENTORY,
        backlog: 0,
        shipmentsInTransit: [SETUP_INCOMING, SETUP_INCOMING],
        incomingOrder: 0, // Order from Wholesaler
        cost: 0
    },
    {
        name: "Factory",
        id: "factory",
        inventory: SETUP_INVENTORY,
        backlog: 0,
        shipmentsInTransit: [SETUP_INCOMING, SETUP_INCOMING], // Factory's manufacturing delay
        incomingOrder: 0, // Order from Distributor
        cost: 0
    }
];

// Customer Demand Logic: simple array or random generation
const customerDemands = [4, 4, 4, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8];

function getCustomerDemand(week) {
    if (week <= customerDemands.length) {
        return customerDemands[week - 1];
    }
    // Random demand for later weeks
    return Math.floor(Math.random() * 5) + 6; // random between 6 and 10
}

// Initialize UI
function initGame() {
    nodes[0].incomingOrder = getCustomerDemand(currentWeek);
    updateUI();
}

function updateUI() {
    // Update Global Headers
    document.getElementById("current-week").textContent = currentWeek;
    document.getElementById("btn-week").textContent = currentWeek;
    document.getElementById("total-cost").textContent = `$${totalChainCost}`;
    
    // Update each node
    nodes.forEach((node, index) => {
        const card = document.getElementById(`${node.id}-node`);
        if(!card) return;

        // Cost
        card.querySelector('.node-cost').textContent = node.cost;

        // Incoming Order / Demand
        if (index === 0) {
            card.querySelector('.demand-value').textContent = node.incomingOrder;
        } else {
            card.querySelector('.incoming-order-val').textContent = currentWeek === 1 ? "--" : node.incomingOrder;
        }

        // Metrics
        card.querySelector('.inventory-val').textContent = node.inventory;
        card.querySelector('.backorder-val').textContent = node.backlog;
        card.querySelector('.shipments-val').textContent = node.shipmentsInTransit.join(', ');
        
        // Clear inputs
        const input = document.getElementById(`order-${node.id}`);
        if(input) {
            input.value = "";
        }
    });
}

function validateInputs() {
    for (let i = 0; i < nodes.length; i++) {
        const val = document.getElementById(`order-${nodes[i].id}`).value;
        if (val === "" || isNaN(val) || parseInt(val) < 0) {
            return false;
        }
    }
    return true;
}

function processWeek() {
    // 1. Get input orders
    const ordersPlaced = [
        parseInt(document.getElementById('order-retailer').value),
        parseInt(document.getElementById('order-wholesaler').value),
        parseInt(document.getElementById('order-distributor').value),
        parseInt(document.getElementById('order-factory').value), // Production order
    ];

    // Temporary arrays to hold shipments to push downstream
    const outgoingShipments = [0, 0, 0, 0]; 

    // 2. Compute Fulfillments (Top to Bottom or Bottom to Top doesn't matter since they are isolated this phase)
    for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        
        // Receive arriving shipments
        const arriving = node.shipmentsInTransit.shift(); // take the shipment arriving this week
        node.inventory += arriving;

        // Process demand
        const totalDemand = node.incomingOrder + node.backlog;
        
        // How much can we ship?
        let amountToShip = 0;
        if (node.inventory >= totalDemand) {
            amountToShip = totalDemand;
            node.inventory -= totalDemand;
            node.backlog = 0;
        } else {
            amountToShip = node.inventory;
            node.backlog = totalDemand - node.inventory;
            node.inventory = 0;
        }

        outgoingShipments[i] = amountToShip;
    }

    // 3. Move state variables between nodes for next week
    // Shipments move Downstream (delay of 1 extra week, making it 2 weeks total)
    // Factory's shipment goes to Distributor (node 2)
    nodes[2].shipmentsInTransit.push(outgoingShipments[3]);
    // Distributor's shipment goes to Wholesaler (node 1)
    nodes[1].shipmentsInTransit.push(outgoingShipments[2]);
    // Wholesaler's shipment goes to Retailer (node 0)
    nodes[0].shipmentsInTransit.push(outgoingShipments[1]);
    
    // Factory adds its own production to its in-transit (production delay)
    nodes[3].shipmentsInTransit.push(outgoingShipments[0] /* wait, no, the outgoingShipment[0] is retailer shipping to customer! */);
    
    // Correction: Factory production order. The factory places an order to itself (production). 
    // It creates it from "raw materials" which are infinite. 
    // Actually, Factory shipping down is outgoingShipments[3].
    // So what does Factory receive? It receives what it ordered 2 weeks ago!
    // So Factory's inTransit gets ordersPlaced[3], not outgoingShipments!
    nodes[3].shipmentsInTransit.pop(); // undo the push above.
    nodes[3].shipmentsInTransit.push(ordersPlaced[3]);


    // Let's refine the movement:
    // Factory ordered `ordersPlaced[3]`. It goes into `nodes[3].shipmentsInTransit` right away.
    // Distributor ordered `ordersPlaced[2]`. It becomes the `incomingOrder` for Factory NEXT week.
    // Wholesaler ordered `ordersPlaced[1]`. It becomes the `incomingOrder` for Distributor NEXT week.
    // Retailer ordered `ordersPlaced[0]`. It becomes the `incomingOrder` for Wholesaler NEXT week.

    nodes[3].incomingOrder = ordersPlaced[2];
    nodes[2].incomingOrder = ordersPlaced[1];
    nodes[1].incomingOrder = ordersPlaced[0];
    
    // Advance week
    currentWeek++;
    nodes[0].incomingOrder = getCustomerDemand(currentWeek); // new customer demand

    // 4. Calculate Costs
    for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        const weekCost = (node.inventory * HOLDING_COST) + (node.backlog * BACKORDER_COST);
        node.cost += weekCost;
        totalChainCost += weekCost;
    }

    updateUI();
}

// Event Listeners
document.getElementById('next-week-btn').addEventListener('click', () => {
    const errorMsg = document.getElementById('error-message');
    if (validateInputs()) {
        errorMsg.textContent = "";
        processWeek();
    } else {
        errorMsg.textContent = "Please enter valid order amounts (≥ 0) for all roles.";
    }
});

// Start game
initGame();
