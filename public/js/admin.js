// ADMIN FUNCTIONS
// Admin functions are now integrated into the account page
// Users with is_admin = 1 will see the admin dashboard after login

function loadAdminOrders() {
  if (!currentUser || !currentUser.is_admin) {
    return;
  }
  
  fetch('/api/admin/orders')
    .then(response => response.json())
    .then(orders => {
      displayAdminOrders(orders);
      calculateAdminStats(orders);
    })
    .catch(error => console.error('Error loading admin orders:', error));
}

function displayAdminOrders(orders) {
  const ordersList = document.getElementById('admin-orders-list');
  ordersList.innerHTML = '';

  orders.forEach(order => {
    const row = document.createElement('tr');
    const orderDate = new Date(order.created_at).toLocaleDateString();
    const confirmButton = order.status === 'pending' 
      ? `<button onclick="confirmOrder(${order.id})" class="btn-confirm">Confirm</button>` 
      : '<span>✓ Confirmed</span>';
    
    row.innerHTML = `
      <td>#${order.id}</td>
      <td>${order.username}</td>
      <td>${order.email}</td>
      <td>R${order.total_amount.toFixed(2)}</td>
      <td><span class="status-badge status-${order.status}">${order.status.toUpperCase()}</span></td>
      <td>${orderDate}</td>
      <td>
        <button onclick="viewOrderItems(${order.id})" class="btn-view-items">View</button>
      </td>
      <td>
        ${confirmButton}
      </td>
    `;
    ordersList.appendChild(row);
  });
}

function calculateAdminStats(orders) {
  const total = orders.length;
  const pending = orders.filter(o => o.status === 'pending').length;
  const confirmed = orders.filter(o => o.status !== 'pending').length;
  const revenue = orders.reduce((sum, o) => sum + o.total_amount, 0);

  document.getElementById('total-orders').textContent = total;
  document.getElementById('pending-orders').textContent = pending;
  document.getElementById('confirmed-orders').textContent = confirmed;
  document.getElementById('total-revenue').textContent = 'R' + revenue.toFixed(2);
}

function confirmOrder(orderId) {
  fetch(`/api/admin/orders/${orderId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'confirmed' })
  })
    .then(response => response.json())
    .then(data => {
      if (data.success) {
        showMessage('Order confirmed successfully!', 'success');
        loadAdminOrders();
      }
    })
    .catch(error => console.error('Error confirming order:', error));
}

function viewOrderItems(orderId) {
  fetch(`/api/admin/orders/${orderId}`)
    .then(response => response.json())
    .then(items => {
      displayOrderItemsModal(items, orderId);
    })
    .catch(error => console.error('Error loading order items:', error));
}

function displayOrderItemsModal(items, orderId) {
  let modalHTML = `<div class="modal-content">
    <h3>Order Items - Order #${orderId}</h3>`;
  
  items.forEach(item => {
    const itemTotal = (item.price * item.quantity).toFixed(2);
    modalHTML += `
      <div class="modal-item">
        <div>
          <p><strong>${item.name}</strong></p>
          <p>Quantity: ${item.quantity}</p>
        </div>
        <div>
          <p>R${item.price.toFixed(2)} each</p>
          <p><strong>R${itemTotal}</strong></p>
        </div>
      </div>
    `;
  });

  if (!document.getElementById('order-items-modal')) {
    const modal = document.createElement('div');
    modal.id = 'order-items-modal';
    modal.className = 'order-items-modal active';
    modal.innerHTML = modalHTML + `<button onclick="closeOrderItems()" class="modal-close-btn">Close</button>`;
    document.body.appendChild(modal);
  } else {
    document.getElementById('order-items-modal').innerHTML = modalHTML + `<button onclick="closeOrderItems()" class="modal-close-btn">Close</button>`;
    document.getElementById('order-items-modal').classList.add('active');
  }
}

function closeOrderItems() {
  const modal = document.getElementById('order-items-modal');
  if (modal) {
    modal.classList.remove('active');
  }
}
