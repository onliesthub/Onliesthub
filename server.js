const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);

const FILES = {
    products: path.join(DATA_DIR, 'products.json'),
    orders: path.join(DATA_DIR, 'orders.json'),
    settings: path.join(DATA_DIR, 'settings.json'),
    categories: path.join(DATA_DIR, 'categories.json')
};

const defaultSettings = {
    storeName: "Onliest Hub",
    heroTitle: "Welcome to Onliest Hub",
    heroSubtitle: "Best Deals & Trendy Products in Bangladesh",
    primaryColor: "#0f172a",
    adminPassword: "admin123"
};
if (!fs.existsSync(FILES.categories)) fs.writeFileSync(FILES.categories, JSON.stringify([], null, 2));
if (!fs.existsSync(FILES.products)) fs.writeFileSync(FILES.products, JSON.stringify([], null, 2));
if (!fs.existsSync(FILES.orders)) fs.writeFileSync(FILES.orders, JSON.stringify([], null, 2));
if (!fs.existsSync(FILES.settings)) fs.writeFileSync(FILES.settings, JSON.stringify(defaultSettings, null, 2));

const readJSON = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const writeJSON = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2));

const getAdminPassword = () => {
    const settings = readJSON(FILES.settings);
    return settings.adminPassword || 'admin123';
};

// Admin Auth Middleware
const requireAdmin = (req, res, next) => {
    const providedPassword = req.headers['x-admin-password'];
    if (!providedPassword || providedPassword !== getAdminPassword()) {
        return res.status(401).json({ error: 'Unauthorized: Invalid admin password' });
    }
    next();
};

// Admin Login Verification Endpoint
app.post('/api/admin/login', (req, res) => {
    const { password } = req.body;
    if (password && password === getAdminPassword()) {
        res.json({ success: true });
    } else {
        res.status(401).json({ error: 'Incorrect password!' });
    }
});

// Products API
app.get('/api/products', (req, res) => res.json(readJSON(FILES.products)));

app.post('/api/products', requireAdmin, (req, res) => {
    const products = readJSON(FILES.products);
    const newProduct = { id: Date.now().toString(), ...req.body };
    products.push(newProduct);
    writeJSON(FILES.products, products);
    res.json(newProduct);
});

app.delete('/api/products/:id', requireAdmin, (req, res) => {
    let products = readJSON(FILES.products);
    products = products.filter(p => p.id !== req.params.id);
    writeJSON(FILES.products, products);
    res.json({ success: true });
});

app.put('/api/products/:id', requireAdmin, (req, res) => {
    let products = readJSON(FILES.products);
    const index = products.findIndex(p => p.id === req.params.id);
    if (index !== -1) {
        products[index] = { ...products[index], ...req.body };
        writeJSON(FILES.products, products);
        res.json(products[index]);
    } else {
        res.status(404).json({ error: 'Product not found' });
    }
});

// Orders API
app.get('/api/orders', (req, res) => res.json(readJSON(FILES.orders)));

app.post('/api/orders', (req, res) => {
    const orders = readJSON(FILES.orders);
    const products = readJSON(FILES.products);
    const newOrder = {
        id: 'ORD-' + Math.floor(100000 + Math.random() * 900000),
        status: 'Pending',
        createdAt: new Date().toISOString(),
        ...req.body
    };

    newOrder.items.forEach(item => {
        const prod = products.find(p => p.id === item.id);
        if (prod && prod.stock >= item.qty) {
            prod.stock -= item.qty;
        }
    });

    orders.unshift(newOrder);
    writeJSON(FILES.orders, orders);
    writeJSON(FILES.products, products);

    console.log(`[NEW ORDER] ${newOrder.id} - Customer: ${newOrder.customerName} (${newOrder.phone})`);
    res.json({ success: true, order: newOrder });
});

// Update Order Status
app.put('/api/orders/:id', requireAdmin, (req, res) => {
    let orders = readJSON(FILES.orders);
    const index = orders.findIndex(o => o.id === req.params.id);
    if (index !== -1) {
        orders[index].status = req.body.status;
        writeJSON(FILES.orders, orders);
        res.json(orders[index]);
    } else {
        res.status(404).json({ error: 'Order not found' });
    }
});

// Delete Order
app.delete('/api/orders/:id', requireAdmin, (req, res) => {
    let orders = readJSON(FILES.orders);
    orders = orders.filter(o => o.id !== req.params.id);
    writeJSON(FILES.orders, orders);
    res.json({ success: true });
});

// Categories API
app.get('/api/categories', (req, res) => res.json(readJSON(FILES.categories)));

app.post('/api/categories', requireAdmin, (req, res) => {
    const categories = readJSON(FILES.categories);
    const name = (req.body.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Category name is required' });
    if (categories.some(c => c.name.toLowerCase() === name.toLowerCase())) {
        return res.status(400).json({ error: 'Category already exists' });
    }
    const newCat = { id: 'CAT-' + Date.now(), name };
    categories.push(newCat);
    writeJSON(FILES.categories, categories);
    res.json(newCat);
});

app.put('/api/categories/:id', requireAdmin, (req, res) => {
    const categories = readJSON(FILES.categories);
    const newName = (req.body.name || '').trim();
    if (!newName) return res.status(400).json({ error: 'Category name is required' });

    const index = categories.findIndex(c => c.id === req.params.id);
    if (index === -1) return res.status(404).json({ error: 'Category not found' });

    const oldName = categories[index].name;
    categories[index].name = newName;
    writeJSON(FILES.categories, categories);

    const products = readJSON(FILES.products);
    let updated = false;
    products.forEach(p => {
        if (p.category === oldName) {
            p.category = newName;
            updated = true;
        }
    });
    if (updated) writeJSON(FILES.products, products);

    res.json(categories[index]);
});

app.delete('/api/categories/:id', requireAdmin, (req, res) => {
    let categories = readJSON(FILES.categories);
    categories = categories.filter(c => c.id !== req.params.id);
    writeJSON(FILES.categories, categories);
    res.json({ success: true });
});

// Settings API (public response hides adminPassword)
app.get('/api/settings', (req, res) => {
    const { adminPassword, ...publicSettings } = readJSON(FILES.settings);
    res.json(publicSettings);
});

app.post('/api/settings', requireAdmin, (req, res) => {
    const currentSettings = readJSON(FILES.settings);
    const updatedSettings = {
        ...currentSettings,
        storeName: req.body.storeName,
        heroTitle: req.body.heroTitle,
        heroSubtitle: req.body.heroSubtitle,
        primaryColor: req.body.primaryColor
    };
    if (req.body.newPassword && req.body.newPassword.trim() !== '') {
        updatedSettings.adminPassword = req.body.newPassword.trim();
    }
    writeJSON(FILES.settings, updatedSettings);
    res.json({ success: true });
});

app.listen(PORT, () => {
    console.log(`Onliest Hub Server running at: http://localhost:${PORT}`);
});
