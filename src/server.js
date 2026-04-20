const express = require('express');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const bodyParser = require('body-parser');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '../public')));

// Database setup
const db = new sqlite3.Database(path.join(__dirname, '../data/hairstore.db'));

// Initialize database tables
db.serialize(() => {
  // Users table
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    is_admin INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Add is_admin column if it doesn't exist (for existing databases)
  db.all("PRAGMA table_info(users)", (err, columns) => {
    if (columns && !columns.find(col => col.name === 'is_admin')) {
      db.run("ALTER TABLE users ADD COLUMN is_admin INTEGER DEFAULT 0");
    }
  });

  // Products table
  db.run(`CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    price REAL NOT NULL,
    category TEXT,
    stock INTEGER DEFAULT 0,
    image_url TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Cart table
  db.run(`CREATE TABLE IF NOT EXISTS cart_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    product_id INTEGER,
    quantity INTEGER DEFAULT 1,
    added_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id),
    FOREIGN KEY(product_id) REFERENCES products(id)
  )`);

  // Orders table
  db.run(`CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    total_amount REAL NOT NULL,
    status TEXT DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  )`);

  // Order items table
  db.run(`CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER,
    product_id INTEGER,
    quantity INTEGER,
    price REAL,
    FOREIGN KEY(order_id) REFERENCES orders(id),
    FOREIGN KEY(product_id) REFERENCES products(id)
  )`);

  // Reviews table
  db.run(`CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    product_id INTEGER,
    rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
    comment TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id),
    FOREIGN KEY(product_id) REFERENCES products(id)
  )`);

  // Order status table
  db.run(`CREATE TABLE IF NOT EXISTS order_status_updates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER,
    status TEXT NOT NULL,
    description TEXT,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(order_id) REFERENCES orders(id)
  )`);

  // Sample products
  db.get(`SELECT COUNT(*) AS count FROM products`, (err, row) => {
    if (err) {
      console.error('Error checking products:', err);
      return;
    }
    if (!row || row.count === 0) {
      const sampleProducts = [
        { name: 'Brazilian Hair Extensions', description: 'Premium 100% human hair', price: 1199.99, category: 'extensions', stock: 50, image_url: '/images/brazilian-hair.jpg' },
        { name: 'Hair Growth Serum', description: 'Promotes natural hair growth', price: 24.99, category: 'serum', stock: 100, image_url: '/images/hair-serum.jpg' },
        { name: 'Deep Conditioning Mask', description: 'Intensive hair treatment', price: 19.99, category: 'treatment', stock: 75, image_url: '/images/conditioning-mask.jpg' },
        { name: 'Silk Hair Pillowcase', description: 'Reduces hair damage while sleeping', price: 34.99, category: 'accessories', stock: 120, image_url: '/images/pillowcase.jpg' },
        { name: 'Hair Straightener Brush', description: 'Ionic straightening brush', price: 44.99, category: 'tools', stock: 40, image_url: '/images/straightener-brush.jpg' },
        { name: 'Moisturizing Shampoo', description: 'For dry and damaged hair', price: 14.99, category: 'shampoo', stock: 200, image_url: '/images/shampoo.jpg' }
      ];

      const stmt = db.prepare('INSERT INTO products (name, description, price, category, stock, image_url) VALUES (?, ?, ?, ?, ?, ?)');
      sampleProducts.forEach(product => {
        stmt.run([product.name, product.description, product.price, product.category, product.stock, product.image_url]);
      });
      stmt.finalize();
      
      // Add sample test orders for admin to see
      addSampleOrders();
    }
  });
  
  // Function to add sample test orders
  function addSampleOrders() {
    // Check if orders already exist
    db.get(`SELECT COUNT(*) AS count FROM orders`, (err, row) => {
      if (err || (row && row.count > 0)) {
        return; // Orders already exist, don't add duplicates
      }
      
      // Create test customer user if doesn't exist
      db.get(`SELECT id FROM users WHERE email = 'customer@test.com'`, (err, user) => {
        let customerId;
        
        if (!user) {
          // Create test customer
          db.run('INSERT INTO users (username, email, password, is_admin) VALUES (?, ?, ?, ?)', 
                 ['Test Customer', 'customer@test.com', 'password123', 0], 
                 function(err) {
            customerId = this.lastID;
            createTestOrders(customerId);
          });
        } else {
          customerId = user.id;
          createTestOrders(customerId);
        }
      });
    });
    
    function createTestOrders(userId) {
      const testOrders = [
        { user_id: userId, total_amount: 1299.98 },
        { user_id: userId, total_amount: 79.97 },
        { user_id: userId, total_amount: 34.99 }
      ];
      
      const stmtOrder = db.prepare('INSERT INTO orders (user_id, total_amount, status) VALUES (?, ?, ?)');
      const stmtItems = db.prepare('INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)');
      const stmtStatus = db.prepare('INSERT INTO order_status_updates (order_id, status, description) VALUES (?, ?, ?)');
      
      testOrders.forEach((order, idx) => {
        db.run('INSERT INTO orders (user_id, total_amount, status) VALUES (?, ?, ?)', 
               [order.user_id, order.total_amount, idx === 0 ? 'pending' : 'confirmed'], 
               function(err) {
          const orderId = this.lastID;
          
          // Add order items
          if (idx === 0) {
            stmtItems.run([orderId, 1, 1, 1199.99]);
            stmtItems.run([orderId, 2, 1, 99.99]);
          } else if (idx === 1) {
            stmtItems.run([orderId, 3, 2, 19.99]);
            stmtItems.run([orderId, 6, 1, 40.00]);
          } else {
            stmtItems.run([orderId, 4, 1, 34.99]);
          }
          
          // Add status update
          stmtStatus.run([orderId, idx === 0 ? 'pending' : 'confirmed', 
                         idx === 0 ? 'Order received' : 'Order confirmed']);
        });
      });
      
      stmtItems.finalize();
      stmtStatus.finalize();
    }
  }
});

// Routes
// Get all products
app.get('/api/products', (req, res) => {
  db.all('SELECT * FROM products', (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

// Get single product
app.get('/api/products/:id', (req, res) => {
  db.get('SELECT * FROM products WHERE id = ?', [req.params.id], (err, row) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(row);
  });
});

// Register user
app.post('/api/auth/register', (req, res) => {
  const { username, email, password } = req.body;
  
  // Check if this is the first user - if so, make them admin
  db.get('SELECT COUNT(*) as count FROM users', (err, countRow) => {
    const isFirstUser = !err && countRow && countRow.count === 0;
    
    db.run('INSERT INTO users (username, email, password, is_admin) VALUES (?, ?, ?, ?)', 
           [username, email, password, isFirstUser ? 1 : 0], 
           function(err) {
      if (err) {
        res.status(400).json({ error: 'User already exists' });
        return;
      }
      res.json({ id: this.lastID, username, email, is_admin: isFirstUser ? 1 : 0 });
    });
  });
});

// Login user
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  db.get('SELECT * FROM users WHERE email = ? AND password = ?', [email, password], (err, row) => {
    if (err || !row) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }
    res.json({ id: row.id, username: row.username, email: row.email, is_admin: row.is_admin });
  });
});

// Add to cart
app.post('/api/cart/add', (req, res) => {
  const { user_id, product_id, quantity } = req.body;
  db.run('INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?)', [user_id, product_id, quantity], function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json({ id: this.lastID });
  });
});

// Get cart items
app.get('/api/cart/:user_id', (req, res) => {
  db.all(`SELECT c.*, p.name, p.price, p.image_url FROM cart_items c 
          JOIN products p ON c.product_id = p.id 
          WHERE c.user_id = ?`, [req.params.user_id], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

// Remove from cart
app.delete('/api/cart/:id', (req, res) => {
  db.run('DELETE FROM cart_items WHERE id = ?', [req.params.id], (err) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json({ success: true });
  });
});

// Create order
app.post('/api/orders', (req, res) => {
  const { user_id, total_amount, items } = req.body;
  
  db.run('INSERT INTO orders (user_id, total_amount) VALUES (?, ?)', [user_id, total_amount], function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    const orderId = this.lastID;
    
    // Add order items
    const stmt = db.prepare('INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)');
    items.forEach(item => {
      stmt.run([orderId, item.product_id, item.quantity, item.price]);
    });
    stmt.finalize();
    
    // Clear cart
    db.run('DELETE FROM cart_items WHERE user_id = ?', [user_id], (err) => {
      res.json({ id: orderId, status: 'pending' });
    });
  });
});

// Get user orders
app.get('/api/orders/:user_id', (req, res) => {
  db.all('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC', [req.params.user_id], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

// Get order details with items and tracking
app.get('/api/orders/:order_id/details', (req, res) => {
  db.get('SELECT * FROM orders WHERE id = ?', [req.params.order_id], (err, order) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    
    db.all(`SELECT oi.*, p.name FROM order_items oi
            JOIN products p ON oi.product_id = p.id
            WHERE oi.order_id = ?`, [req.params.order_id], (err, items) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      
      db.all('SELECT * FROM order_status_updates WHERE order_id = ? ORDER BY updated_at ASC', [req.params.order_id], (err, tracking) => {
        if (err) {
          res.status(500).json({ error: err.message });
          return;
        }
        res.json({ order, items, tracking });
      });
    });
  });
});

// Add review
app.post('/api/reviews', (req, res) => {
  const { user_id, product_id, rating, comment } = req.body;
  
  if (!rating || rating < 1 || rating > 5) {
    res.status(400).json({ error: 'Rating must be between 1 and 5' });
    return;
  }
  
  db.run('INSERT INTO reviews (user_id, product_id, rating, comment) VALUES (?, ?, ?, ?)',
         [user_id, product_id, rating, comment],
         function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json({ id: this.lastID, user_id, product_id, rating, comment });
  });
});

// Get product reviews
app.get('/api/reviews/:product_id', (req, res) => {
  db.all(`SELECT r.*, u.username FROM reviews r
          JOIN users u ON r.user_id = u.id
          WHERE r.product_id = ?
          ORDER BY r.created_at DESC`, [req.params.product_id], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

// Get all reviews for user
app.get('/api/reviews/user/:user_id', (req, res) => {
  db.all(`SELECT r.*, p.name as product_name FROM reviews r
          JOIN products p ON r.product_id = p.id
          WHERE r.user_id = ?
          ORDER BY r.created_at DESC`, [req.params.user_id], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

// Get all reviews (admin)
app.get('/api/admin/reviews', (req, res) => {
  db.all(`SELECT r.*, u.username, p.name as product_name FROM reviews r
          JOIN users u ON r.user_id = u.id
          JOIN products p ON r.product_id = p.id
          ORDER BY r.created_at DESC`, (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

// Update order status with tracking
app.put('/api/orders/:order_id/track', (req, res) => {
  const { status, description } = req.body;
  
  db.run('UPDATE orders SET status = ? WHERE id = ?', [status, req.params.order_id], (err) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    
    db.run('INSERT INTO order_status_updates (order_id, status, description) VALUES (?, ?, ?)',
           [req.params.order_id, status, description],
           function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.json({ success: true, status, description });
    });
  });
});

// Get all orders (admin)
app.get('/api/admin/orders', (req, res) => {
  db.all(`SELECT o.*, u.username, u.email FROM orders o
          JOIN users u ON o.user_id = u.id
          ORDER BY o.created_at DESC`, (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

// Get order details (admin)
app.get('/api/admin/orders/:order_id', (req, res) => {
  db.all(`SELECT oi.*, p.name FROM order_items oi
          JOIN products p ON oi.product_id = p.id
          WHERE oi.order_id = ?`, [req.params.order_id], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

// Update order status (admin)
app.put('/api/admin/orders/:order_id', (req, res) => {
  const { status } = req.body;
  db.run('UPDATE orders SET status = ? WHERE id = ?', [status, req.params.order_id], function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json({ success: true, status });
  });
});

// Serve main page
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Reset database endpoint (for development)
app.get('/api/reset-database', (req, res) => {
  db.run('DELETE FROM users', (err) => {
    if (err) {
      res.status(500).json({ error: 'Failed to reset database' });
      return;
    }
    db.run('DELETE FROM orders', (err) => {
      if (err) {
        res.status(500).json({ error: 'Failed to reset database' });
        return;
      }
      db.run('DELETE FROM cart_items', (err) => {
        if (err) {
          res.status(500).json({ error: 'Failed to reset database' });
          return;
        }
        res.json({ success: true, message: 'Database reset. All users deleted. Next registered user will be admin.' });
      });
    });
  });
});

// Error handling
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`Hair Store is running on http://localhost:${PORT}`);
});

// Close database on exit
process.on('exit', () => {
  db.close();
});
