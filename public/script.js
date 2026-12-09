let products = [];
let categories = [];
let selectedCategory = 'All';
let cart = [];
let activeDetailProduct = null;
let detailQty = 1;
let checkoutConfig = {
    delivery: { insideDhaka: 60, outsideDhaka: 120 },
    methods: { cod: true, bkash: false, nagad: false, card: false }
};
let currentSubtotal = 0;

async function initStore() {
    try {
        const settingsRes = await fetch('/api/settings');
        const settings = await settingsRes.json();
        if (settings.storeName) {
            document.getElementById('store-name').innerText = settings.storeName;
            document.getElementById('page-title').innerText = `${settings.storeName} - Official Store`;
        }
        if (settings.heroTitle) document.getElementById('hero-title').innerText = settings.heroTitle;
        if (settings.heroSubtitle) document.getElementById('hero-subtitle').innerText = settings.heroSubtitle;
        if (settings.primaryColor) {
            document.documentElement.style.setProperty('--primary-color', settings.primaryColor);
        }

        const [prodRes, catRes] = await Promise.all([
            fetch('/api/products'),
            fetch('/api/categories')
        ]);
        products = await prodRes.json();
        categories = await catRes.json();

        const configRes = await fetch('/api/public/checkout-config');
        if (configRes.ok) {
            checkoutConfig = await configRes.json();
        }
        setupCheckoutOptions();

        renderCategoryButtons();
        applyFilters();
    } catch (err) {
        console.error('Error loading store data:', err);
    }
}

function renderCategoryButtons() {
    const container = document.getElementById('category-filters');
    if (!container) return;

    const allCats = ['All', ...categories.map(c => c.name)];
    container.innerHTML = allCats.map(cat => {
        const isActive = selectedCategory === cat;
        const style = isActive
            ? 'background: var(--primary-color, #0f172a); color: white; border: 1px solid var(--primary-color, #0f172a);'
            : 'background: white; color: #334155; border: 1px solid #cbd5e1;';
        return `<button type="button" onclick="selectCategory('${cat.replace(/'/g, "\\'")}')" style="${style} padding: 8px 18px; border-radius: 20px; cursor: pointer; font-weight: 600; font-size: 0.9rem; transition: 0.2s;">${cat}</button>`;
    }).join('');
}

function selectCategory(cat) {
    selectedCategory = cat;
    renderCategoryButtons();
    applyFilters();
}

function applyFilters() {
    const keyword = (document.getElementById('search-input')?.value || '').toLowerCase();
    const filtered = products.filter(p => {
        const matchesCategory = selectedCategory === 'All' || (p.category || '').toLowerCase() === selectedCategory.toLowerCase();
        const matchesSearch = p.name.toLowerCase().includes(keyword);
        return matchesCategory && matchesSearch;
    });
    renderProducts(filtered);
}

function renderProducts(listToRender = products) {
    const grid = document.getElementById('product-grid');
    if (listToRender.length === 0) {
        grid.innerHTML = '<p>No products found matching your selection.</p>';
        return;
    }

    grid.innerHTML = listToRender.map(p => {
        const hasDiscount = p.regularPrice && Number(p.regularPrice) > Number(p.price);
        const discountPercent = hasDiscount
            ? Math.round(((Number(p.regularPrice) - Number(p.price)) / Number(p.regularPrice)) * 100)
            : 0;

        return `
        <div class="product-card">
            ${hasDiscount ? `<span class="discount-badge">-${discountPercent}% OFF</span>` : ''}
            <img src="${p.image || 'https://via.placeholder.com/300x220?text=No+Image'}" alt="${p.name}" onclick="openProductDetails('${p.id}')" style="cursor: pointer;">
            <div class="product-info">
                ${p.category ? `<span style="display:inline-block; background:#f1f5f9; color:#475569; font-size:0.75rem; font-weight:600; padding:2px 8px; border-radius:4px; margin-bottom:6px; width: fit-content;">${p.category}</span>` : ''}
                <h3 onclick="openProductDetails('${p.id}')" style="cursor: pointer;">${p.name}</h3>
                <p class="product-desc">${p.description ? p.description.slice(0, 75) + (p.description.length > 75 ? '...' : '') : ''}</p>
                <div class="product-price">
                    ৳ ${p.price}
                    ${hasDiscount ? `<span class="regular-price">৳ ${p.regularPrice}</span>` : ''}
                    <div class="product-stock" style="margin-top: 2px;">${p.stock > 0 ? `In Stock (${p.stock})` : 'Out of Stock'}</div>
                </div>
                <div style="display: flex; gap: 8px;">
                    <button class="btn-primary" style="flex: 1; padding: 10px 12px; font-size: 0.9rem;" onclick="addToCart('${p.id}')" ${p.stock <= 0 ? 'disabled' : ''}>
                        ${p.stock > 0 ? 'Add to Cart' : 'Out of Stock'}
                    </button>
                    <button type="button" onclick="openProductDetails('${p.id}')" style="background: #f1f5f9; color: #0f172a; border: 1px solid #cbd5e1; padding: 10px 12px; border-radius: 6px; cursor: pointer; font-weight: 600; font-size: 0.9rem;">
                        Details
                    </button>
                </div>
            </div>
        </div>
    `}).join('');
}

// Product Details Modal Functions
function openProductDetails(productId) {
    const product = products.find(p => p.id === productId);
    if (!product) return;

    activeDetailProduct = product;
    detailQty = 1;

    document.getElementById('detail-img').src = product.image || 'https://via.placeholder.com/400x320?text=No+Image';
    const catEl = document.getElementById('detail-category');
    if (product.category) {
        catEl.innerText = product.category;
        catEl.style.display = 'inline-block';
    } else {
        catEl.style.display = 'none';
    }

    document.getElementById('detail-title').innerText = product.name;

    const hasDiscount = product.regularPrice && Number(product.regularPrice) > Number(product.price);
    document.getElementById('detail-price-box').innerHTML = `
        <span style="font-size: 1.5rem; font-weight: bold; color: var(--accent-color);">৳ ${product.price}</span>
        ${hasDiscount ? `<span class="regular-price" style="font-size: 1.1rem;">৳ ${product.regularPrice}</span>` : ''}
    `;

    const stockEl = document.getElementById('detail-stock');
    if (product.stock > 0) {
        stockEl.innerHTML = `<span style="color: #10b981; font-weight: 600;">● In Stock</span> (${product.stock} units available)`;
    } else {
        stockEl.innerHTML = `<span style="color: #ef4444; font-weight: 600;">● Out of Stock</span>`;
    }

    document.getElementById('detail-desc').innerText = product.description || 'No detailed description available for this product.';
    document.getElementById('detail-qty').innerText = detailQty;

    const addBtn = document.getElementById('detail-add-cart-btn');
    const buyBtn = document.getElementById('detail-buy-now-btn');
    addBtn.disabled = product.stock <= 0;
    buyBtn.disabled = product.stock <= 0;

    addBtn.onclick = () => {
        addToCart(product.id, detailQty);
        document.getElementById('product-details-modal').classList.add('hidden');
    };

    buyBtn.onclick = () => {
        addToCart(product.id, detailQty);
        document.getElementById('product-details-modal').classList.add('hidden');
        openCheckoutModal();
    };

    document.getElementById('product-details-modal').classList.remove('hidden');
}

function changeDetailQty(delta) {
    if (!activeDetailProduct) return;
    const nextQty = detailQty + delta;
    if (nextQty >= 1 && nextQty <= activeDetailProduct.stock) {
        detailQty = nextQty;
        document.getElementById('detail-qty').innerText = detailQty;
    }
}

document.getElementById('close-product-modal').onclick = () => {
    document.getElementById('product-details-modal').classList.add('hidden');
};

function addToCart(productId, qtyToAdd = 1) {
    const product = products.find(p => p.id === productId);
    if (!product || product.stock <= 0) return;

    const existing = cart.find(item => item.id === productId);
    if (existing) {
        if (existing.qty + qtyToAdd <= product.stock) {
            existing.qty += qtyToAdd;
        } else {
            alert(`Only ${product.stock} units available in stock!`);
            return;
        }
    } else {
        cart.push({ id: product.id, name: product.name, price: Number(product.price), qty: qtyToAdd });
    }
    updateCartUI();
}

function updateCartUI() {
    const totalQty = cart.reduce((sum, item) => sum + item.qty, 0);
    document.getElementById('cart-count').innerText = totalQty;
}

const modal = document.getElementById('checkout-modal');
function setupCheckoutOptions() {
    const zoneSelect = document.getElementById('delivery-zone');
    if (zoneSelect) {
        zoneSelect.innerHTML = `
            <option value="inside">Inside Dhaka City (৳ ${checkoutConfig.delivery.insideDhaka})</option>
            <option value="outside">Outside Dhaka (All Bangladesh) (৳ ${checkoutConfig.delivery.outsideDhaka})</option>
        `;
    }

    const methodSelect = document.getElementById('payment-method');
    if (methodSelect) {
        methodSelect.innerHTML = '';
        if (checkoutConfig.methods.bkash) {
            methodSelect.innerHTML += `<option value="bkash">bKash</option>`;
        }
        if (checkoutConfig.methods.nagad) {
            methodSelect.innerHTML += `<option value="nagad">Nagad</option>`;
        }
        if (checkoutConfig.methods.card) {
            methodSelect.innerHTML += `<option value="card">Debit / Credit Card (MasterCard / Visa)</option>`;
        }
        if (checkoutConfig.methods.cod) {
            methodSelect.innerHTML += `<option value="cod">Cash on Delivery</option>`;
        }
    }
    togglePaymentFields();
}

function recalculateCheckoutTotal() {
    const zone = document.getElementById('delivery-zone').value;
    const deliveryFee = zone === 'inside'
        ? Number(checkoutConfig.delivery.insideDhaka)
        : Number(checkoutConfig.delivery.outsideDhaka);

    document.getElementById('cart-subtotal').innerText = `৳ ${currentSubtotal}`;
    document.getElementById('cart-delivery-fee').innerText = `৳ ${deliveryFee}`;
    document.getElementById('cart-total').innerText = `৳ ${currentSubtotal + deliveryFee}`;
}

function togglePaymentFields() {
    const methodEl = document.getElementById('payment-method');
    const noticeEl = document.getElementById('payment-gateway-notice');
    if (!methodEl || !noticeEl) return;

    const method = methodEl.value;
    if (method === 'bkash') {
        noticeEl.innerText = 'Confirm Order চাপলে আপনাকে সরাসরি bKash পেমেন্ট গেটওয়েতে নিয়ে যাওয়া হবে।';
    } else if (method === 'nagad') {
        noticeEl.innerText = 'Confirm Order চাপলে আপনাকে সরাসরি Nagad পেমেন্ট গেটওয়েতে নিয়ে যাওয়া হবে।';
    } else if (method === 'card') {
        noticeEl.innerText = 'MasterCard, Visa, Debit বা Credit Card দিয়ে নিরাপদে পেমেন্ট করতে পারবেন।';
    } else {
        noticeEl.innerText = 'পণ্য হাতে পেয়ে ডেলিভারি ম্যানকে সম্পূর্ণ টাকা পরিশোধ করবেন।';
    }
}

function openCheckoutModal() {
    if (cart.length === 0) {
        alert('Your cart is empty!');
        return;
    }
    const list = document.getElementById('cart-items-list');
    currentSubtotal = 0;
    list.innerHTML = cart.map(item => {
        const itemTotal = item.price * item.qty;
        currentSubtotal += itemTotal;
        return `<div class="cart-item-row"><span>${item.name} x ${item.qty}</span><strong>৳ ${itemTotal}</strong></div>`;
    }).join('');

    recalculateCheckoutTotal();
    togglePaymentFields();
    modal.classList.remove('hidden');
}

document.getElementById('cart-btn').onclick = openCheckoutModal;
document.getElementById('close-modal').onclick = () => modal.classList.add('hidden');

document.getElementById('order-form').onsubmit = async (e) => {
    e.preventDefault();
    const deliveryArea = document.getElementById('delivery-zone').value;
    const deliveryCharge = deliveryArea === 'inside'
        ? Number(checkoutConfig.delivery.insideDhaka)
        : Number(checkoutConfig.delivery.outsideDhaka);
    const paymentMethod = document.getElementById('payment-method').value;

    const orderData = {
        customerName: document.getElementById('cust-name').value,
        name: document.getElementById('cust-name').value,
        phone: document.getElementById('cust-phone').value,
        address: document.getElementById('cust-address').value,
        deliveryArea: deliveryArea,
        deliveryCharge: deliveryCharge,
        subtotal: currentSubtotal,
        total: currentSubtotal + deliveryCharge,
        paymentMethod: paymentMethod,
        items: cart
    };

    const res = await fetch('/api/orders/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orderData)
    });

    const result = await res.json();

    if (res.ok) {
        if (result.gatewayUrl) {
            window.location.href = result.gatewayUrl;
            return;
        }
        alert(`Order placed successfully! Order ID: ${result.orderId}`);
        cart = [];
        updateCartUI();
        modal.classList.add('hidden');
        document.getElementById('order-form').reset();
        initStore();
    } else {
        alert(result.message || 'Failed to submit order. Please try again.');
    }
};

document.getElementById('search-input').addEventListener('input', applyFilters);

// Order Tracking Logic
const trackModal = document.getElementById('track-modal');
document.getElementById('open-track-modal').onclick = (e) => {
    e.preventDefault();
    document.getElementById('track-result').innerHTML = '';
    document.getElementById('track-order-form').reset();
    trackModal.classList.remove('hidden');
};

document.getElementById('close-track-modal').onclick = () => trackModal.classList.add('hidden');

document.getElementById('track-order-form').onsubmit = async (e) => {
    e.preventDefault();
    const query = document.getElementById('track-query').value.trim().toLowerCase();
    const resultDiv = document.getElementById('track-result');
    resultDiv.innerHTML = '<p style="color:#64748b;">Searching orders...</p>';

    try {
        const res = await fetch('/api/orders');
        const allOrders = await res.json();
        const matched = allOrders.filter(o =>
            (o.id && o.id.toLowerCase() === query) ||
            (o.phone && o.phone.toLowerCase().includes(query))
        );

        if (matched.length === 0) {
            resultDiv.innerHTML = '<p style="color:#ef4444; font-weight:600;">No order found with this Order ID or Phone Number.</p>';
            return;
        }

        const statusColors = {
            Pending: '#f59e0b',
            Confirmed: '#2563eb',
            Shipped: '#8b5cf6',
            Delivered: '#10b981',
            Cancelled: '#ef4444'
        };

        resultDiv.innerHTML = matched.map(o => {
            const status = o.status || 'Pending';
            const badgeColor = statusColors[status] || '#475569';
            const itemsText = (o.items && o.items.length)
                ? o.items.map(i => `${i.name} (x${i.qty})`).join(', ')
                : 'N/A';

            return `
                <div style="border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; margin-bottom: 12px; background: #f8fafc; text-align: left;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                        <strong style="font-size: 1rem; color: #0f172a;">${o.id}</strong>
                        <span style="background: ${badgeColor}; color: white; padding: 4px 10px; border-radius: 12px; font-size: 0.8rem; font-weight: 600;">${status}</span>
                    </div>
                    <p style="font-size: 0.88rem; color: #334155; margin-bottom: 4px;"><strong>Customer:</strong> ${o.customerName}</p>
                    <p style="font-size: 0.88rem; color: #334155; margin-bottom: 4px;"><strong>Items:</strong> ${itemsText}</p>
                    <p style="font-size: 0.88rem; color: #334155; margin-bottom: 4px;"><strong>Total:</strong> ৳ ${o.total}</p>
                    <p style="font-size: 0.82rem; color: #64748b;"><strong>Date:</strong> ${new Date(o.createdAt).toLocaleDateString('en-US')}</p>
                </div>
            `;
        }).join('');
    } catch (err) {
        resultDiv.innerHTML = '<p style="color:#ef4444;">Error fetching order details. Please try again.</p>';
    }
};

initStore();
