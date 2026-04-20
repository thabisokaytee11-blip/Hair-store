// Global state
let currentUser = null;
let cart = [];
let products = [];

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
  loadProducts();
  loadUserFromStorage();
  updateCartView();
});

// Page Navigation
function showPage(pageName) {
  // Prevent admin from accessing shop/cart/checkout
  if (currentUser && currentUser.is_admin) {
    if (['shop', 'cart', 'checkout', 'home'].includes(pageName)) {
      // Only show account page for admin (show admin dashboard)
      pageName = 'account';
    }
  }
  
  // Hide all pages
  const pages = document.querySelectorAll('.page');
  pages.forEach(page => page.classList.remove('active'));

  // Show selected page
  const selectedPage = document.getElementById(pageName);
  if (selectedPage) {
    selectedPage.classList.add('active');

    // Load content for specific pages
    if (pageName === 'shop') {
      loadProducts();
    } else if (pageName === 'cart') {
      updateCartView();
    } else if (pageName === 'account' && currentUser) {
      if (currentUser.is_admin) {
        loadAdminOrders();
      } else {
        loadUserOrders();
      }
    }
  }
}

// Load Products
function loadProducts() {
  fetch('/api/products')
    .then(response => response.json())
    .then(data => {
      products = data;
      displayProducts(data);
    })
    .catch(error => console.error('Error loading products:', error));
}

// Display Products
function displayProducts(productsToDisplay) {
  const grid = document.getElementById('products-grid');
  grid.innerHTML = '';

  productsToDisplay.forEach(product => {
    const card = document.createElement('div');
    card.className = 'product-card';
    card.innerHTML = `
      <div class="product-image" onclick="openProductModal(${product.id})" style="cursor: pointer;">
        <img src="${product.image_url}" alt="${product.name}">
      </div>
      <div class="product-info">
        <h3>${product.name}</h3>
        <p class="product-category">${product.category}</p>
        <p>${product.description}</p>
        <div class="product-price">R${product.price.toFixed(2)}</div>
        <button onclick="addToCart(${product.id}, '${product.name}', ${product.price})" class="btn btn-primary">Add to Cart</button>
        <button onclick="openProductModal(${product.id})" class="btn btn-secondary">View Details & Reviews</button>
      </div>
    `;
    grid.appendChild(card);
  });
}

// Filter Products
function filterProducts() {
  const search = document.getElementById('search').value.toLowerCase();
  const category = document.getElementById('category-filter').value;

  const filtered = products.filter(product => {
    const matchesSearch = product.name.toLowerCase().includes(search) || 
                          product.description.toLowerCase().includes(search);
    const matchesCategory = !category || product.category === category;
    return matchesSearch && matchesCategory;
  });

  displayProducts(filtered);
}

// Add to Cart
function addToCart(productId, productName, productPrice) {
  if (!currentUser) {
    showMessage('Please login to add items to cart', 'error');
    showPage('account');
    return;
  }
  
  if (currentUser.is_admin) {
    showMessage('Admin cannot place orders', 'error');
    return;
  }

  const existingItem = cart.find(item => item.product_id === productId);

  if (existingItem) {
    existingItem.quantity++;
  } else {
    cart.push({
      product_id: productId,
      name: productName,
      price: productPrice,
      quantity: 1
    });
  }

  // Save to backend
  fetch('/api/cart/add', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      user_id: currentUser.id,
      product_id: productId,
      quantity: 1
    })
  })
  .then(response => response.json())
  .then(data => {
    updateCartView();
    showMessage(`${productName} added to cart!`, 'success');
  })
  .catch(error => console.error('Error adding to cart:', error));
}

// Update Cart View
function updateCartView() {
  // Update cart count
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  document.getElementById('cart-count').textContent = cartCount;

  // Update cart items table
  const cartItemsTable = document.getElementById('cart-items');
  cartItemsTable.innerHTML = '';

  let subtotal = 0;

  cart.forEach((item, index) => {
    const total = item.price * item.quantity;
    subtotal += total;

    const row = document.createElement('tr');
    row.innerHTML = `
      <td>${item.name}</td>
      <td>R${item.price.toFixed(2)}</td>
      <td><input type="number" value="${item.quantity}" min="1" onchange="updateQuantity(${index}, this.value)"></td>
      <td>R${total.toFixed(2)}</td>
      <td><button onclick="removeFromCart(${index})" class="btn btn-danger">Remove</button></td>
    `;
    cartItemsTable.appendChild(row);
  });

  // Update totals
  const tax = subtotal * 0.1;
  const total = subtotal + tax;

  document.getElementById('subtotal').textContent = `R${subtotal.toFixed(2)}`;
  document.getElementById('tax').textContent = `R${tax.toFixed(2)}`;
  document.getElementById('total').textContent = `R${total.toFixed(2)}`;
  document.getElementById('checkout-total').textContent = `R${total.toFixed(2)}`;
}

// Update Quantity
function updateQuantity(index, newQuantity) {
  cart[index].quantity = Math.max(1, parseInt(newQuantity));
  updateCartView();
}

// Remove from Cart
function removeFromCart(index) {
  cart.splice(index, 1);
  updateCartView();
}

// Checkout
function checkout() {
  if (!currentUser) {
    showMessage('Please login to checkout', 'error');
    showPage('account');
    return;
  }
  
  if (currentUser.is_admin) {
    showMessage('Admin cannot place orders', 'error');
    return;
  }
  
  if (cart.length === 0) {
    showMessage('Your cart is empty', 'error');
    return;
  }
  
  showPage('checkout');
}

// Place Order
function placeOrder(event) {
  event.preventDefault();
  
  if (currentUser.is_admin) {
    showMessage('Admin cannot place orders', 'error');
    return;
  }

  const subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const tax = subtotal * 0.1;
  const total = subtotal + tax;

  fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      user_id: currentUser.id,
      total_amount: total,
      items: cart
    })
  })
  .then(response => response.json())
  .then(data => {
    cart = [];
    updateCartView();
    showMessage('Order placed successfully!', 'success');
    showPage('home');
    loadUserOrders();
  })
  .catch(error => {
    console.error('Error placing order:', error);
    showMessage('Error placing order', 'error');
  });
}

// Authentication
function toggleAuthForm() {
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  
  loginForm.style.display = loginForm.style.display === 'none' ? 'block' : 'none';
  registerForm.style.display = registerForm.style.display === 'none' ? 'block' : 'none';
}

function register(event) {
  event.preventDefault();

  const username = document.getElementById('register-username').value;
  const email = document.getElementById('register-email').value;
  const password = document.getElementById('register-password').value;

  fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, email, password })
  })
  .then(response => response.json())
  .then(data => {
    if (data.error) {
      showMessage(data.error, 'error');
    } else {
      showMessage('Registration successful! Please login.', 'success');
      document.getElementById('register-form').reset();
      toggleAuthForm();
    }
  })
  .catch(error => {
    console.error('Error registering:', error);
    showMessage('Error during registration', 'error');
  });
}

function login(event) {
  event.preventDefault();

  const email = document.getElementById('login-email').value;
  const password = document.getElementById('login-password').value;

  fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  })
  .then(response => response.json())
  .then(data => {
    if (data.error) {
      showMessage(data.error, 'error');
    } else {
      currentUser = data;
      localStorage.setItem('currentUser', JSON.stringify(currentUser));
      updateAccountView();
      showMessage(`Welcome, ${data.username}!`, 'success');
      showPage('home');
    }
  })
  .catch(error => {
    console.error('Error logging in:', error);
    showMessage('Error during login', 'error');
  });
}

function logout() {
  currentUser = null;
  cart = [];
  localStorage.removeItem('currentUser');
  updateAccountView();
  updateCartView();
  showMessage('Logged out successfully', 'success');
  showPage('home');
}

function updateAccountView() {
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const userInfo = document.getElementById('user-info');
  const adminSection = document.getElementById('admin-section');
  const accountTabs = document.querySelector('.account-tabs');
  const tabContents = document.querySelectorAll('.tab-content');
  const navCart = document.querySelector('.nav-links li:nth-child(3)');
  const navShop = document.querySelector('.nav-links li:nth-child(2)');

  if (currentUser) {
    loginForm.style.display = 'none';
    registerForm.style.display = 'none';
    userInfo.style.display = 'block';
    document.getElementById('username').textContent = currentUser.username;
    
    if (currentUser.is_admin) {
      // ADMIN MODE - Hide shopping features and tabs
      adminSection.style.display = 'block';
      if (accountTabs) accountTabs.style.display = 'none';
      tabContents.forEach(tab => tab.style.display = 'none');
      
      if (navCart) navCart.style.display = 'none';
      if (navShop) navShop.style.display = 'none';
      
      loadAdminOrders();
    } else {
      // REGULAR USER MODE
      adminSection.style.display = 'none';
      if (accountTabs) accountTabs.style.display = 'flex';
      tabContents.forEach(tab => {
        tab.style.display = tab.id === 'orders-tab' ? 'block' : 'none';
      });
      
      if (navCart) navCart.style.display = 'list-item';
      if (navShop) navShop.style.display = 'list-item';
      
      loadUserOrders();
    }
  } else {
    loginForm.style.display = 'block';
    registerForm.style.display = 'none';
    userInfo.style.display = 'none';
    adminSection.style.display = 'none';
    if (accountTabs) accountTabs.style.display = 'flex';
    if (navCart) navCart.style.display = 'list-item';
    if (navShop) navShop.style.display = 'list-item';
    document.getElementById('login-form').reset();
  }
}

function loadUserFromStorage() {
  const stored = localStorage.getItem('currentUser');
  if (stored) {
    currentUser = JSON.parse(stored);
    updateAccountView();
  }
}

function loadUserOrders() {
  if (!currentUser) return;

  fetch(`/api/orders/${currentUser.id}`)
    .then(response => response.json())
    .then(orders => {
      const ordersList = document.getElementById('orders-list');
      ordersList.innerHTML = '';

      if (orders.length === 0) {
        ordersList.innerHTML = '<p>No orders yet. <a href="#" onclick="showPage(\'shop\')">Start shopping</a></p>';
        return;
      }

      orders.forEach(order => {
        const orderDiv = document.createElement('div');
        orderDiv.className = 'order-item';
        orderDiv.innerHTML = `
          <h4>Order #${order.id}</h4>
          <p>Total: <strong>R${order.total_amount.toFixed(2)}</strong></p>
          <p>Status: <span class="order-status ${order.status}">${order.status.toUpperCase()}</span></p>
          <p>Date: ${new Date(order.created_at).toLocaleDateString()}</p>
        `;
        ordersList.appendChild(orderDiv);
      });
    })
    .catch(error => console.error('Error loading orders:', error));
}

// Product Modal Functions
let selectedProductId = null;
let selectedRating = 0;

function openProductModal(productId) {
  selectedProductId = productId;
  selectedRating = 0;
  document.getElementById('rating-value').textContent = '0';
  
  // Find product
  const product = products.find(p => p.id === productId);
  if (!product) return;
  
  // Display product details
  document.getElementById('detail-image').src = product.image_url;
  document.getElementById('detail-name').textContent = product.name;
  document.getElementById('detail-description').textContent = product.description;
  document.getElementById('detail-price').textContent = product.price.toFixed(2);
  document.getElementById('detail-stock').textContent = product.stock > 0 ? product.stock : 'Out of Stock';
  
  // Load reviews
  loadProductReviews(productId);
  
  // Show add review form if user is logged in
  if (currentUser) {
    document.getElementById('add-review-form').style.display = 'block';
  } else {
    document.getElementById('add-review-form').style.display = 'none';
  }
  
  document.getElementById('product-modal').style.display = 'block';
}

function closeProductModal() {
  document.getElementById('product-modal').style.display = 'none';
  selectedProductId = null;
  selectedRating = 0;
}

function addToCartFromDetail() {
  const product = products.find(p => p.id === selectedProductId);
  if (product) {
    addToCart(product.id, product.name, product.price);
    closeProductModal();
  }
}

// Review Functions
function loadProductReviews(productId) {
  fetch(`/api/reviews/${productId}`)
    .then(response => response.json())
    .then(reviews => {
      const container = document.getElementById('reviews-container');
      container.innerHTML = '';
      
      if (reviews.length === 0) {
        container.innerHTML = '<p>No reviews yet. Be the first to review!</p>';
        return;
      }
      
      // Calculate average rating
      const avgRating = (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1);
      document.getElementById('rating-average').textContent = `★★★★★ ${avgRating}/5 (${reviews.length} reviews)`;
      
      reviews.forEach(review => {
        const stars = '★'.repeat(review.rating) + '☆'.repeat(5 - review.rating);
        const reviewDiv = document.createElement('div');
        reviewDiv.className = 'review-item';
        reviewDiv.innerHTML = `
          <div class="review-header">
            <strong>${review.username}</strong>
            <span class="review-rating">${stars}</span>
          </div>
          <p>${review.comment || 'No comment'}</p>
          <small>${new Date(review.created_at).toLocaleDateString()}</small>
        `;
        container.appendChild(reviewDiv);
      });
    })
    .catch(error => console.error('Error loading reviews:', error));
}

function setRating(rating) {
  selectedRating = rating;
  document.getElementById('rating-value').textContent = rating;
  
  // Update star display
  const stars = document.querySelectorAll('.stars .star');
  stars.forEach((star, index) => {
    if (index < rating) {
      star.style.color = '#FFB81C';
    } else {
      star.style.color = '#ccc';
    }
  });
}

function submitReview() {
  if (!currentUser) {
    showMessage('Please login to submit a review', 'error');
    return;
  }
  
  if (selectedRating === 0) {
    showMessage('Please select a rating', 'error');
    return;
  }
  
  const comment = document.getElementById('review-comment').value;
  
  fetch('/api/reviews', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      user_id: currentUser.id,
      product_id: selectedProductId,
      rating: selectedRating,
      comment: comment
    })
  })
  .then(response => response.json())
  .then(data => {
    showMessage('Review submitted successfully!', 'success');
    document.getElementById('review-comment').value = '';
    document.getElementById('rating-value').textContent = '0';
    document.querySelectorAll('.stars .star').forEach(star => star.style.color = '#ccc');
    loadProductReviews(selectedProductId);
  })
  .catch(error => {
    console.error('Error submitting review:', error);
    showMessage('Error submitting review', 'error');
  });
}

// Account Tab Switching
function switchAccountTab(tabName) {
  // Hide all tabs
  document.querySelectorAll('.tab-content').forEach(tab => {
    tab.style.display = 'none';
  });
  
  // Remove active class from all buttons
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.classList.remove('active');
  });
  
  // Show selected tab
  document.getElementById(tabName + '-tab').style.display = 'block';
  event.target.classList.add('active');
  
  // Load data for the tab
  if (tabName === 'tracking') {
    loadOrderTracking();
  } else if (tabName === 'reviews') {
    loadUserReviews();
  }
}

// Order Tracking
function loadOrderTracking() {
  if (!currentUser) return;

  fetch(`/api/orders/${currentUser.id}`)
    .then(response => response.json())
    .then(orders => {
      const trackingList = document.getElementById('tracking-list');
      trackingList.innerHTML = '';

      if (orders.length === 0) {
        trackingList.innerHTML = '<p>No orders to track</p>';
        return;
      }

      orders.forEach(order => {
        const trackDiv = document.createElement('div');
        trackDiv.className = 'tracking-item';
        trackDiv.innerHTML = `
          <div class="tracking-header">
            <h4>Order #${order.id}</h4>
            <span class="order-status ${order.status}">${order.status.toUpperCase()}</span>
          </div>
          <p>Total: R${order.total_amount.toFixed(2)}</p>
          <p>Ordered: ${new Date(order.created_at).toLocaleDateString()}</p>
          <button onclick="viewOrderDetails(${order.id})" class="btn btn-secondary">View Details</button>
        `;
        trackingList.appendChild(trackDiv);
      });
    })
    .catch(error => console.error('Error loading tracking:', error));
}

function viewOrderDetails(orderId) {
  fetch(`/api/orders/${orderId}/details`)
    .then(response => response.json())
    .then(data => {
      const { order, items, tracking } = data;
      
      // Create a modal for order details
      const modal = document.createElement('div');
      modal.style.cssText = `
        position: fixed;
        z-index: 2000;
        left: 0;
        top: 0;
        width: 100%;
        height: 100%;
        background-color: rgba(0, 0, 0, 0.5);
        display: flex;
        align-items: center;
        justify-content: center;
      `;
      
      let itemsHtml = '';
      items.forEach(item => {
        itemsHtml += `<li style="padding: 0.5rem 0; border-bottom: 1px solid #eee;">${item.name} x${item.quantity} - R${(item.price * item.quantity).toFixed(2)}</li>`;
      });
      
      let trackingHtml = '';
      tracking.forEach(update => {
        trackingHtml += `
          <div class="timeline-item">
            <div class="timeline-date" style="font-weight: bold; color: #d4af37; font-size: 0.9rem;">${new Date(update.updated_at).toLocaleDateString()}</div>
            <div class="timeline-status" style="font-weight: 600; color: #2d2d2d; margin: 0.5rem 0;">${update.status.toUpperCase()}</div>
            <p style="color: #666; margin: 0.5rem 0 0 0;">${update.description || ''}</p>
          </div>
        `;
      });
      
      modal.innerHTML = `
        <div style="background-color: #fef5e7; padding: 2rem; border-radius: 5px; max-width: 600px; width: 90%; max-height: 80vh; overflow-y: auto; box-shadow: 0 4px 20px rgba(0,0,0,0.3);">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem;">
            <h3 style="color: #2d2d2d; font-size: 1.5rem;">Order #${order.id} Details</h3>
            <button onclick="this.closest('div').parentElement.parentElement.remove()" style="background: none; border: none; font-size: 1.5rem; cursor: pointer; color: #aaa;">×</button>
          </div>
          
          <div style="background: white; padding: 1rem; border-radius: 3px; margin-bottom: 1.5rem;">
            <p style="margin: 0.5rem 0;"><strong>Status:</strong> <span style="display: inline-block; background: #fff3cd; color: #856404; padding: 0.25rem 0.75rem; border-radius: 20px; font-size: 0.85rem; font-weight: bold;">${order.status.toUpperCase()}</span></p>
            <p style="margin: 0.5rem 0;"><strong>Total Amount:</strong> R${order.total_amount.toFixed(2)}</p>
            <p style="margin: 0.5rem 0;"><strong>Order Date:</strong> ${new Date(order.created_at).toLocaleDateString()}</p>
          </div>
          
          <h4 style="color: #2d2d2d; margin: 1.5rem 0 0.5rem 0;">Items Ordered:</h4>
          <ul style="list-style: none; padding: 0; background: white; border-radius: 3px; padding: 1rem;">
            ${itemsHtml}
          </ul>
          
          <h4 style="color: #2d2d2d; margin: 1.5rem 0 0.5rem 0;">Tracking Timeline:</h4>
          <div style="background: white; padding: 1rem; border-radius: 3px; border-left: 3px solid #d4af37; padding-left: 2rem;">
            ${trackingHtml || '<p style="color: #999;">No tracking updates yet.</p>'}
          </div>
          
          <button onclick="this.closest('div').parentElement.remove()" style="background: #d4af37; color: #2d2d2d; padding: 0.8rem 2rem; border: none; border-radius: 3px; cursor: pointer; font-weight: 600; margin-top: 1.5rem; font-size: 1rem;">Close</button>
        </div>
      `;
      
      document.body.appendChild(modal);
    })
    .catch(error => {
      console.error('Error loading order details:', error);
      showMessage('Error loading order details', 'error');
    });
}

// User Reviews
function loadUserReviews() {
  if (!currentUser) return;

  fetch(`/api/reviews/user/${currentUser.id}`)
    .then(response => response.json())
    .then(userReviews => {
      const reviewsList = document.getElementById('reviews-list');
      reviewsList.innerHTML = '';

      if (userReviews.length === 0) {
        reviewsList.innerHTML = '<p>You haven\'t written any reviews yet. <a href="#" onclick="showPage(\'shop\')">Shop now</a></p>';
        return;
      }

      userReviews.forEach(review => {
        const stars = '★'.repeat(review.rating) + '☆'.repeat(5 - review.rating);
        const reviewDiv = document.createElement('div');
        reviewDiv.className = 'review-item';
        reviewDiv.innerHTML = `
          <h4>${review.product_name}</h4>
          <div class="review-rating">${stars}</div>
          <p>${review.comment}</p>
          <small>${new Date(review.created_at).toLocaleDateString()}</small>
        `;
        reviewsList.appendChild(reviewDiv);
      });
    })
    .catch(error => console.error('Error loading user reviews:', error));
}

// Utility Functions
function showMessage(message, type) {
  const container = document.querySelector('body');
  const messageDiv = document.createElement('div');
  messageDiv.className = `message ${type}`;
  messageDiv.textContent = message;
  container.appendChild(messageDiv);

  setTimeout(() => {
    messageDiv.remove();
  }, 3000);
}

// ===== ADMIN FUNCTIONS =====

// Load Admin Orders
function loadAdminOrders() {
  if (!currentUser || !currentUser.is_admin) return;

  fetch('/api/admin/orders')
    .then(response => response.json())
    .then(orders => {
      const ordersList = document.getElementById('admin-orders-list');
      ordersList.innerHTML = '';

      // Calculate stats
      let totalOrders = orders.length;
      let pendingCount = orders.filter(o => o.status === 'pending').length;
      let confirmedCount = orders.filter(o => o.status === 'confirmed' || o.status === 'shipped').length;
      let totalRevenue = orders.reduce((sum, o) => sum + o.total_amount, 0);

      document.getElementById('total-orders').textContent = totalOrders;
      document.getElementById('pending-orders').textContent = pendingCount;
      document.getElementById('confirmed-orders').textContent = confirmedCount;
      document.getElementById('total-revenue').textContent = 'R' + totalRevenue.toFixed(2);

      if (orders.length === 0) {
        ordersList.innerHTML = '<tr><td colspan="8" style="text-align: center; padding: 2rem;">No orders yet</td></tr>';
        return;
      }

      orders.forEach(order => {
        const row = document.createElement('tr');
        const statusBadgeClass = `order-status ${order.status}`;
        row.innerHTML = `
          <td>#${order.id}</td>
          <td>${order.username}</td>
          <td>${order.email}</td>
          <td>R${order.total_amount.toFixed(2)}</td>
          <td><span class="${statusBadgeClass}">${order.status.toUpperCase()}</span></td>
          <td>${new Date(order.created_at).toLocaleDateString()}</td>
          <td><button onclick="viewAdminOrderItems(${order.id})" class="btn btn-secondary">View</button></td>
          <td><button onclick="openShippingManager(${order.id})" class="btn btn-primary">Manage Shipping</button></td>
        `;
        ordersList.appendChild(row);
      });
    })
    .catch(error => console.error('Error loading admin orders:', error));
}

// View Admin Order Items
function viewAdminOrderItems(orderId) {
  fetch(`/api/admin/orders/${orderId}`)
    .then(response => response.json())
    .then(items => {
      let itemsList = '<ul style="list-style: none; padding: 0;">';
      items.forEach(item => {
        itemsList += `<li style="padding: 0.5rem 0; border-bottom: 1px solid #eee;"><strong>${item.name}</strong> - Qty: ${item.quantity}, Price: R${item.price.toFixed(2)}</li>`;
      });
      itemsList += '</ul>';
      alert('Order Items:\n\n' + itemsList);
    })
    .catch(error => console.error('Error loading order items:', error));
}

// Shipping Management Modal
function openShippingManager(orderId) {
  fetch(`/api/orders/${orderId}/details`)
    .then(response => response.json())
    .then(data => {
      const { order } = data;
      
      const modal = document.createElement('div');
      modal.id = `shipping-modal-${orderId}`;
      modal.style.cssText = `
        position: fixed;
        z-index: 2000;
        left: 0;
        top: 0;
        width: 100%;
        height: 100%;
        background-color: rgba(0, 0, 0, 0.5);
        display: flex;
        align-items: center;
        justify-content: center;
      `;
      
      modal.innerHTML = `
        <div style="background-color: #fef5e7; padding: 2rem; border-radius: 5px; max-width: 600px; width: 90%; box-shadow: 0 4px 20px rgba(0,0,0,0.3);">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem;">
            <h3 style="color: #2d2d2d; font-size: 1.5rem;">Manage Shipping - Order #${order.id}</h3>
            <button onclick="closeShippingModal(${orderId})" style="background: none; border: none; font-size: 1.5rem; cursor: pointer; color: #aaa;">×</button>
          </div>
          
          <div style="background: white; padding: 1rem; border-radius: 3px; margin-bottom: 1.5rem;">
            <p style="margin: 0.5rem 0;"><strong>Customer:</strong> Order #${order.id}</p>
            <p style="margin: 0.5rem 0;"><strong>Total:</strong> R${order.total_amount.toFixed(2)}</p>
            <p style="margin: 0.5rem 0;"><strong>Current Status:</strong> <span style="display: inline-block; background: #fff3cd; color: #856404; padding: 0.25rem 0.75rem; border-radius: 20px; font-size: 0.85rem; font-weight: bold;">${order.status.toUpperCase()}</span></p>
          </div>

          <div style="background: #f9f9f9; padding: 1.5rem; border-radius: 3px; margin-bottom: 1.5rem;">
            <h4 style="color: #2d2d2d; margin-bottom: 1rem;">Update Shipping Status</h4>
            
            <div style="margin-bottom: 1rem;">
              <label style="display: block; font-weight: 600; margin-bottom: 0.5rem;">Order Status:</label>
              <select id="shipping-status-${orderId}" style="width: 100%; padding: 0.8rem; border: 1px solid #ddd; border-radius: 3px; font-size: 1rem;">
                <option value="pending" ${order.status === 'pending' ? 'selected' : ''}>Pending</option>
                <option value="confirmed" ${order.status === 'confirmed' ? 'selected' : ''}>Confirmed</option>
                <option value="processing" ${order.status === 'processing' ? 'selected' : ''}>Processing</option>
                <option value="shipped" ${order.status === 'shipped' ? 'selected' : ''}>Shipped</option>
                <option value="in_transit" ${order.status === 'in_transit' ? 'selected' : ''}>In Transit</option>
                <option value="delivered" ${order.status === 'delivered' ? 'selected' : ''}>Delivered</option>
                <option value="cancelled" ${order.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
              </select>
            </div>

            <div style="margin-bottom: 1rem;">
              <label style="display: block; font-weight: 600; margin-bottom: 0.5rem;">Tracking Number:</label>
              <input type="text" id="tracking-number-${orderId}" placeholder="Enter tracking number" style="width: 100%; padding: 0.8rem; border: 1px solid #ddd; border-radius: 3px; font-size: 1rem;">
            </div>

            <div style="margin-bottom: 1rem;">
              <label style="display: block; font-weight: 600; margin-bottom: 0.5rem;">Update Description:</label>
              <textarea id="shipping-description-${orderId}" placeholder="e.g., Order packed and ready to ship, Package out for delivery, etc." style="width: 100%; padding: 0.8rem; border: 1px solid #ddd; border-radius: 3px; font-size: 1rem; height: 100px; resize: vertical;"></textarea>
            </div>
          </div>

          <div style="display: flex; gap: 1rem;">
            <button onclick="submitShippingUpdate(${order.id})" style="background: #d4af37; color: #2d2d2d; padding: 0.8rem 2rem; border: none; border-radius: 3px; cursor: pointer; font-weight: 600; font-size: 1rem; flex: 1;">Update Shipping</button>
            <button onclick="closeShippingModal(${orderId})" style="background: #999; color: white; padding: 0.8rem 2rem; border: none; border-radius: 3px; cursor: pointer; font-weight: 600; font-size: 1rem; flex: 1;">Cancel</button>
          </div>
        </div>
      `;
      
      document.body.appendChild(modal);
    })
    .catch(error => {
      console.error('Error opening shipping manager:', error);
      showMessage('Error loading order', 'error');
    });
}

// Close shipping modal
function closeShippingModal(orderId) {
  const modal = document.getElementById(`shipping-modal-${orderId}`);
  if (modal) {
    modal.remove();
  }
}

// Submit Shipping Update
function submitShippingUpdate(orderId) {
  const status = document.getElementById(`shipping-status-${orderId}`).value;
  const trackingNumber = document.getElementById(`tracking-number-${orderId}`).value;
  const description = document.getElementById(`shipping-description-${orderId}`).value;

  if (!status) {
    showMessage('Please select a status', 'error');
    return;
  }

  if (!description) {
    showMessage('Please enter an update description', 'error');
    return;
  }

  console.log('Updating order', orderId, 'with status:', status);

  // Update order status with tracking info
  fetch(`/api/orders/${orderId}/track`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      status: status,
      description: description + (trackingNumber ? ` | Tracking: ${trackingNumber}` : '')
    })
  })
  .then(response => {
    if (!response.ok) throw new Error('Failed to update shipping');
    return response.json();
  })
  .then(data => {
    console.log('Shipping updated:', data);
    showMessage('Shipping updated successfully!', 'success');
    
    // Close modal
    closeShippingModal(orderId);
    
    // Reload orders after a short delay
    setTimeout(() => {
      loadAdminOrders();
    }, 500);
  })
  .catch(error => {
    console.error('Error updating shipping:', error);
    showMessage('Error updating shipping: ' + error.message, 'error');
  });
}

// Update Shipping Status (deprecated - use submitShippingUpdate instead)
function updateShipping(orderId) {
  submitShippingUpdate(orderId);
}
