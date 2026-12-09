const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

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
const PAYMENT_SETTINGS_FILE = path.join(DATA_DIR, 'payment-settings.json');

function getPaymentSettings() {
    if (!fs.existsSync(PAYMENT_SETTINGS_FILE)) {
        return {
            delivery: { insideDhaka: 60, outsideDhaka: 120 },
            cod: { enabled: true },
            bkash: { enabled: false },
            nagad: { enabled: false },
            card: { enabled: false }
        };
    }
    return JSON.parse(fs.readFileSync(PAYMENT_SETTINGS_FILE, 'utf8'));
}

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

// ১. অ্যাডমিন প্যানেলের জন্য: সেটিংস ও API Key পড়া
app.get("/api/admin/payment-settings", requireAdmin, (req, res) => {
    res.json(getPaymentSettings());
});

// ২. অ্যাডমিন প্যানেলের জন্য: সেটিংস ও API Key সেভ করা
app.post("/api/admin/payment-settings", requireAdmin, (req, res) => {
    try {
        fs.writeFileSync(PAYMENT_SETTINGS_FILE, JSON.stringify(req.body, null, 2));
        res.json({ success: true, message: "পেমেন্ট ও ডেলিভারি সেটিংস সফলভাবে সেভ হয়েছে!" });
    } catch (err) {
        res.status(500).json({ success: false, message: "সেভ করতে সমস্যা হয়েছে।" });
    }
});

// ৩. কাস্টমার সাইটের জন্য: চালু থাকা পেমেন্ট অপশন ও ডেলিভারি চার্জ পাঠানো
app.get("/api/public/checkout-config", (req, res) => {
    const settings = getPaymentSettings();
    res.json({
        delivery: settings.delivery,
        methods: {
            cod: settings.cod.enabled,
            bkash: settings.bkash.enabled,
            nagad: settings.nagad.enabled,
            card: settings.card.enabled
        }
    });
});

// ৪. অর্ডার সেভ ও অনলাইন পেমেন্ট গেটওয়ে প্রসেস করা
app.post("/api/orders/checkout", async (req, res) => {
    try {
        const settings = getPaymentSettings();
        const order = req.body;
        const orderId = "ORD-" + Date.now();

        const deliveryCharge = order.deliveryArea === "inside"
            ? Number(settings.delivery.insideDhaka)
            : Number(settings.delivery.outsideDhaka);

        const subtotal = Number(order.subtotal) || 0;
        const totalAmount = subtotal + deliveryCharge;

        const newOrder = {
            ...order,
            id: orderId,
            orderId,
            deliveryCharge,
            total: totalAmount,
            totalAmount,
            status: "Pending",
            paymentStatus: "Pending",
            createdAt: new Date().toISOString()
        };

        const saveOrder = (orderItem) => {
            let orders = [];
            if (fs.existsSync(FILES.orders)) {
                orders = JSON.parse(fs.readFileSync(FILES.orders, "utf8"));
            }
            const products = readJSON(FILES.products);
            (orderItem.items || []).forEach(item => {
                const prod = products.find(p => p.id === item.id);
                if (prod && prod.stock >= item.qty) {
                    prod.stock -= item.qty;
                }
            });
            writeJSON(FILES.products, products);

            orders.unshift(orderItem);
            fs.writeFileSync(FILES.orders, JSON.stringify(orders, null, 2));
        };

        // ক. Cash on Delivery
        if (order.paymentMethod === "cod") {
            saveOrder(newOrder);
            return res.json({ success: true, orderId });
        }

        // খ. bKash API
        if (order.paymentMethod === "bkash" && settings.bkash.enabled) {
            const tokenRes = await fetch(`${settings.bkash.baseUrl}/tokenized/checkout/token/grant`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "username": settings.bkash.username,
                    "password": settings.bkash.password
                },
                body: JSON.stringify({
                    app_key: settings.bkash.appKey,
                    app_secret: settings.bkash.appSecret
                })
            });
            const tokenData = await tokenRes.json();

            const payRes = await fetch(`${settings.bkash.baseUrl}/tokenized/checkout/create`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": tokenData.id_token,
                    "X-APP-Key": settings.bkash.appKey
                },
                body: JSON.stringify({
                    mode: "0011",
                    payerReference: order.phone,
                    callbackURL: `${req.protocol}://${req.get("host")}/api/payment/callback?orderId=${orderId}&method=bkash`,
                    amount: totalAmount.toString(),
                    currency: "BDT",
                    intent: "sale",
                    merchantInvoiceNumber: orderId
                })
            });
            const payData = await payRes.json();
            saveOrder(newOrder);
            return res.json({ gatewayUrl: payData.bkashURL });
        }

        // গ. Nagad API
        if (order.paymentMethod === "nagad" && settings.nagad.enabled) {
            saveOrder(newOrder);
            return res.json({
                gatewayUrl: `/api/nagad/init?orderId=${orderId}&amount=${totalAmount}`
            });
        }

        // ঘ. Card (MasterCard / Visa / Debit / Credit)
        if (order.paymentMethod === "card" && settings.card.enabled) {
            const baseUrl = settings.card.isLive
                ? "https://securepay.sslcommerz.com/gwprocess/v4/api.php"
                : "https://sandbox.sslcommerz.com/gwprocess/v4/api.php";

            const formData = new URLSearchParams({
                store_id: settings.card.storeId,
                store_passwd: settings.card.storePassword,
                total_amount: totalAmount,
                currency: "BDT",
                tran_id: orderId,
                success_url: `${req.protocol}://${req.get("host")}/api/payment/callback?orderId=${orderId}&status=success`,
                fail_url: `${req.protocol}://${req.get("host")}/api/payment/callback?orderId=${orderId}&status=fail`,
                cancel_url: `${req.protocol}://${req.get("host")}/api/payment/callback?orderId=${orderId}&status=cancel`,
                cus_name: order.name,
                cus_phone: order.phone,
                cus_add1: order.address,
                cus_city: order.deliveryArea === "inside" ? "Dhaka" : "Outside Dhaka",
                cus_country: "Bangladesh",
                shipping_method: "NO",
                product_name: "Onliest Hub Order",
                product_category: "Ecommerce",
                product_profile: "general"
            });

            const sslRes = await fetch(baseUrl, { method: "POST", body: formData });
            const sslData = await sslRes.json();
            saveOrder(newOrder);
            return res.json({ gatewayUrl: sslData.GatewayPageURL });
        }

        res.status(400).json({ success: false, message: "নির্বাচিত পেমেন্ট মাধ্যমটি বর্তমানে সক্রিয় নেই।" });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: "পেমেন্ট প্রসেস করতে সমস্যা হয়েছে।" });
    }
});

app.listen(PORT, () => {
    console.log(`Onliest Hub Server running at: http://localhost:${PORT}`);
});
