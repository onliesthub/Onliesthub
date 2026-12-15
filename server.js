const express = require('express');
const path = require('path');
const mongoose = require('mongoose');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// MongoDB Connection (Serverless Safe)
let isConnected = false;
async function connectDB() {
    if (isConnected) return;
    if (!process.env.MONGO_URI) {
        console.error('MONGO_URI is missing in environment variables!');
        return;
    }
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    isConnected = true;
    console.log('Connected to MongoDB Atlas');
}

app.use(async (req, res, next) => {
    try {
        await connectDB();
        next();
    } catch (err) {
        console.error('Database connection error:', err);
        res.status(500).json({ error: 'Database connection failed' });
    }
});

// Flexible Mongoose Schemas (Preserves all existing fields)
const productSchema = new mongoose.Schema({ id: { type: String, required: true, unique: true } }, { strict: false });
const orderSchema = new mongoose.Schema({ id: { type: String, required: true, unique: true } }, { strict: false });
const categorySchema = new mongoose.Schema({ id: { type: String, required: true, unique: true }, name: String }, { strict: false });
const configSchema = new mongoose.Schema({ key: { type: String, required: true, unique: true }, data: mongoose.Schema.Types.Mixed });

const Product = mongoose.models.Product || mongoose.model('Product', productSchema);
const Order = mongoose.models.Order || mongoose.model('Order', orderSchema);
const Category = mongoose.models.Category || mongoose.model('Category', categorySchema);
const Config = mongoose.models.Config || mongoose.model('Config', configSchema);

const defaultSettings = {
    storeName: "Onliest Hub",
    heroTitle: "Welcome to Onliest Hub",
    heroSubtitle: "Best Deals & Trendy Products in Bangladesh",
    primaryColor: "#0f172a",
    adminPassword: "admin123"
};

const defaultPaymentSettings = {
    delivery: { insideDhaka: 60, outsideDhaka: 120 },
    cod: { enabled: true },
    bkash: { enabled: false },
    nagad: { enabled: false },
    card: { enabled: false }
};

async function getSettings() {
    let doc = await Config.findOne({ key: 'site_settings' });
    if (!doc) {
        doc = await Config.create({ key: 'site_settings', data: defaultSettings });
    }
    return doc.data;
}

async function getPaymentSettings() {
    let doc = await Config.findOne({ key: 'payment_settings' });
    if (!doc) {
        doc = await Config.create({ key: 'payment_settings', data: defaultPaymentSettings });
    }
    return doc.data;
}

// Admin Auth Middleware
const requireAdmin = async (req, res, next) => {
    const providedPassword = req.headers['x-admin-password'];
    const settings = await getSettings();
    const adminPassword = settings.adminPassword || 'admin123';
    if (!providedPassword || providedPassword !== adminPassword) {
        return res.status(401).json({ error: 'Unauthorized: Invalid admin password' });
    }
    next();
};

// Admin Login Verification Endpoint
app.post('/api/admin/login', async (req, res) => {
    const { password } = req.body;
    const settings = await getSettings();
    const adminPassword = settings.adminPassword || 'admin123';
    if (password && password === adminPassword) {
        res.json({ success: true });
    } else {
        res.status(401).json({ error: 'Incorrect password!' });
    }
});

// Products API
app.get('/api/products', async (req, res) => {
    const products = await Product.find({}, { _id: 0, __v: 0 }).lean();
    res.json(products);
});

app.post('/api/products', requireAdmin, async (req, res) => {
    const newProduct = { id: Date.now().toString(), ...req.body };
    await Product.create(newProduct);
    res.json(newProduct);
});

app.delete('/api/products/:id', requireAdmin, async (req, res) => {
    await Product.deleteOne({ id: req.params.id });
    res.json({ success: true });
});

app.put('/api/products/:id', requireAdmin, async (req, res) => {
    const updated = await Product.findOneAndUpdate(
        { id: req.params.id },
        { $set: req.body },
        { new: true, projection: { _id: 0, __v: 0 } }
    ).lean();
    if (updated) {
        res.json(updated);
    } else {
        res.status(404).json({ error: 'Product not found' });
    }
});

// Orders API
app.get('/api/orders', async (req, res) => {
    const orders = await Order.find({}, { _id: 0, __v: 0 }).sort({ createdAt: -1 }).lean();
    res.json(orders);
});

app.post('/api/orders', async (req, res) => {
    const newOrder = {
        id: 'ORD-' + Math.floor(100000 + Math.random() * 900000),
        status: 'Pending',
        createdAt: new Date().toISOString(),
        ...req.body
    };

    for (const item of (newOrder.items || [])) {
        await Product.updateOne(
            { id: item.id, stock: { $gte: item.qty } },
            { $inc: { stock: -item.qty } }
        );
    }

    await Order.create(newOrder);
    console.log(`[NEW ORDER] ${newOrder.id} - Customer: ${newOrder.customerName} (${newOrder.phone})`);
    res.json({ success: true, order: newOrder });
});

// Update Order Status
app.put('/api/orders/:id', requireAdmin, async (req, res) => {
    const updated = await Order.findOneAndUpdate(
        { id: req.params.id },
        { $set: { status: req.body.status } },
        { new: true, projection: { _id: 0, __v: 0 } }
    ).lean();
    if (updated) {
        res.json(updated);
    } else {
        res.status(404).json({ error: 'Order not found' });
    }
});

// Delete Order
app.delete('/api/orders/:id', requireAdmin, async (req, res) => {
    await Order.deleteOne({ id: req.params.id });
    res.json({ success: true });
});

// Categories API
app.get('/api/categories', async (req, res) => {
    const categories = await Category.find({}, { _id: 0, __v: 0 }).lean();
    res.json(categories);
});

app.post('/api/categories', requireAdmin, async (req, res) => {
    const name = (req.body.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Category name is required' });
    const exists = await Category.findOne({ name: { $regex: new RegExp(`^${name}$`, 'i') } });
    if (exists) {
        return res.status(400).json({ error: 'Category already exists' });
    }
    const newCat = { id: 'CAT-' + Date.now(), name };
    await Category.create(newCat);
    res.json(newCat);
});

app.put('/api/categories/:id', requireAdmin, async (req, res) => {
    const newName = (req.body.name || '').trim();
    if (!newName) return res.status(400).json({ error: 'Category name is required' });

    const cat = await Category.findOne({ id: req.params.id });
    if (!cat) return res.status(404).json({ error: 'Category not found' });

    const oldName = cat.name;
    cat.name = newName;
    await cat.save();

    await Product.updateMany({ category: oldName }, { $set: { category: newName } });
    res.json({ id: cat.id, name: cat.name });
});

app.delete('/api/categories/:id', requireAdmin, async (req, res) => {
    await Category.deleteOne({ id: req.params.id });
    res.json({ success: true });
});

// Settings API (public response hides adminPassword)
app.get('/api/settings', async (req, res) => {
    const settings = await getSettings();
    const { adminPassword, ...publicSettings } = settings;
    res.json(publicSettings);
});

app.post('/api/settings', requireAdmin, async (req, res) => {
    const currentSettings = await getSettings();
    const updatedSettings = {
        ...currentSettings,
        ...req.body,
        storeName: req.body.storeName,
        heroTitle: req.body.heroTitle,
        heroSubtitle: req.body.heroSubtitle,
        primaryColor: req.body.primaryColor
    };
    delete updatedSettings.newPassword;
    if (req.body.newPassword && req.body.newPassword.trim() !== '') {
        updatedSettings.adminPassword = req.body.newPassword.trim();
    }
    await Config.findOneAndUpdate(
        { key: 'site_settings' },
        { $set: { data: updatedSettings } },
        { upsert: true }
    );
    res.json({ success: true });
});

// ১. অ্যাডমিন প্যানেলের জন্য: সেটিংস ও API Key পড়া
app.get("/api/admin/payment-settings", requireAdmin, async (req, res) => {
    res.json(await getPaymentSettings());
});

// ২. অ্যাডমিন প্যানেলের জন্য: সেটিংস ও API Key সেভ করা
app.post("/api/admin/payment-settings", requireAdmin, async (req, res) => {
    try {
        await Config.findOneAndUpdate(
            { key: 'payment_settings' },
            { $set: { data: req.body } },
            { upsert: true }
        );
        res.json({ success: true, message: "পেমেন্ট ও ডেলিভারি সেটিংস সফলভাবে সেভ হয়েছে!" });
    } catch (err) {
        res.status(500).json({ success: false, message: "সেভ করতে সমস্যা হয়েছে।" });
    }
});

// ৩. কাস্টমার সাইটের জন্য: চালু থাকা পেমেন্ট অপশন ও ডেলিভারি চার্জ পাঠানো
app.get("/api/public/checkout-config", async (req, res) => {
    const settings = await getPaymentSettings();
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
        const settings = await getPaymentSettings();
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

        const saveOrder = async (orderItem) => {
            for (const item of (orderItem.items || [])) {
                await Product.updateOne(
                    { id: item.id, stock: { $gte: item.qty } },
                    { $inc: { stock: -item.qty } }
                );
            }
            await Order.create(orderItem);
        };

        // ক. Cash on Delivery
        if (order.paymentMethod === "cod") {
            await saveOrder(newOrder);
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
            await saveOrder(newOrder);
            return res.json({ gatewayUrl: payData.bkashURL });
        }

        // গ. Nagad API
        if (order.paymentMethod === "nagad" && settings.nagad.enabled) {
            await saveOrder(newOrder);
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
            await saveOrder(newOrder);
            return res.json({ gatewayUrl: sslData.GatewayPageURL });
        }

        res.status(400).json({ success: false, message: "নির্বাচিত পেমেন্ট মাধ্যমটি বর্তমানে সক্রিয় নেই।" });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: "পেমেন্ট প্রসেস করতে সমস্যা হয়েছে।" });
    }
});

if (process.env.NODE_ENV !== 'production') {
    app.listen(PORT, () => {
        console.log(`Onliest Hub Server running at: http://localhost:${PORT}`);
    });
}

module.exports = app;
