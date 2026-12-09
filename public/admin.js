let allProducts = [];

function getAuthHeaders(includeJson = false) {
    const pwd = sessionStorage.getItem('onliest_admin_pwd') || '';
    const headers = { 'x-admin-password': pwd };
    if (includeJson) headers['Content-Type'] = 'application/json';
    return headers;
}

async function checkAdminSession() {
    const savedPwd = sessionStorage.getItem('onliest_admin_pwd');
    if (!savedPwd) {
        showLoginScreen();
        return;
    }
    const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: savedPwd })
    });
    if (res.ok) {
        unlockAdminPanel();
    } else {
        sessionStorage.removeItem('onliest_admin_pwd');
        showLoginScreen();
    }
}

function showLoginScreen() {
    document.getElementById('admin-login-overlay').style.display = 'flex';
}

function unlockAdminPanel() {
    document.getElementById('admin-login-overlay').style.display = 'none';
    loadAdminData();
}

function logoutAdmin() {
    sessionStorage.removeItem('onliest_admin_pwd');
    location.reload();
}

document.getElementById('admin-login-form').onsubmit = async (e) => {
    e.preventDefault();
    const pwdInput = document.getElementById('admin-password-input').value;
    const errorEl = document.getElementById('login-error-msg');
    errorEl.style.display = 'none';

    const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: pwdInput })
    });

    if (res.ok) {
        sessionStorage.setItem('onliest_admin_pwd', pwdInput);
        document.getElementById('admin-password-input').value = '';
        unlockAdminPanel();
    } else {
        errorEl.style.display = 'block';
    }
};

function switchTab(tabId, el) {
    document.querySelectorAll('.tab-section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    document.getElementById(`tab-${tabId}`).classList.add('active');
    el.classList.add('active');
}

async function loadAdminData() {
    // 1. Load Orders
    const ordersRes = await fetch('/api/orders');
    const orders = await ordersRes.json();
    document.getElementById('stat-orders').innerText = orders.length;
    const totalRev = orders.reduce((sum, o) => sum + Number(o.total), 0);
    document.getElementById('stat-revenue').innerText = `৳ ${totalRev}`;

    document.getElementById('orders-table').innerHTML = orders.length
        ? orders.map(o => {
            const itemsList = (o.items && o.items.length)
                ? o.items.map(i => `${i.name} (x${i.qty})`).join(', ')
                : 'N/A';
            const currentStatus = o.status || 'Pending';
            return `
            <tr>
                <td>
                    <strong>${o.id}</strong><br>
                    <small style="color:#64748b;">${new Date(o.createdAt).toLocaleDateString('en-US')}</small>
                </td>
                <td>${o.customerName}<br><small style="color:#475569;">${o.phone}</small></td>
                <td>${o.address}</td>
                <td>${itemsList}</td>
                <td><strong>৳ ${o.total}</strong></td>
                <td>
                    <select onchange="updateOrderStatus('${o.id}', this.value)" style="padding: 6px 8px; border-radius: 5px; border: 1px solid #cbd5e1; font-weight: 600; cursor: pointer;">
                        <option value="Pending" ${currentStatus === 'Pending' ? 'selected' : ''}>Pending</option>
                        <option value="Confirmed" ${currentStatus === 'Confirmed' ? 'selected' : ''}>Confirmed</option>
                        <option value="Shipped" ${currentStatus === 'Shipped' ? 'selected' : ''}>Shipped</option>
                        <option value="Delivered" ${currentStatus === 'Delivered' ? 'selected' : ''}>Delivered</option>
                        <option value="Cancelled" ${currentStatus === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
                    </select>
                </td>
                <td>
                    <button class="btn btn-danger" onclick="deleteOrder('${o.id}')">Delete</button>
                </td>
            </tr>
        `;
        }).join('')
        : '<tr><td colspan="7" style="text-align:center; color:#64748b;">No orders placed yet.</td></tr>';

    // Load Categories
    const catRes = await fetch('/api/categories');
    const categories = await catRes.json();

    document.getElementById('admin-categories-list').innerHTML = categories.length
        ? categories.map(c => `
            <span style="display: inline-flex; align-items: center; gap: 8px; background: #e0f2fe; color: #0369a1; padding: 6px 12px; border-radius: 20px; font-size: 0.9rem; font-weight: 600;">
                ${c.name}
                <button type="button" onclick="editCategory('${c.id}', '${c.name.replace(/'/g, "\\'")}')" style="background: #0284c7; color: white; border: none; border-radius: 4px; padding: 2px 6px; cursor: pointer; font-size: 0.75rem;">Edit</button>
                <button type="button" onclick="deleteCategory('${c.id}')" style="background: #ef4444; color: white; border: none; border-radius: 50%; width: 20px; height: 20px; cursor: pointer; font-size: 0.75rem; line-height: 1;">&times;</button>
            </span>
        `).join('')
        : '<small style="color:#64748b;">No categories added yet. Add one above to get started.</small>';

    const catSelect = document.getElementById('p-category');
    catSelect.innerHTML = '<option value="">-- Select a Category --</option>' +
        categories.map(c => `<option value="${c.name}">${c.name}</option>`).join('');

    // 2. Load Products
    const prodRes = await fetch('/api/products');
    allProducts = await prodRes.json();
    const totalStock = allProducts.reduce((sum, p) => sum + Number(p.stock), 0);
    document.getElementById('stat-stock').innerText = totalStock;

    document.getElementById('admin-products-table').innerHTML = allProducts.length
        ? allProducts.map(p => `
            <tr>
                <td>${p.name}</td>
                <td><span style="background:#e2e8f0; padding:3px 8px; border-radius:4px; font-size:0.85rem;">${p.category || 'Uncategorized'}</span></td>
                <td><strong>৳ ${p.price}</strong></td>
                <td>${p.stock} units</td>
                <td>
                    <button class="btn" style="padding: 6px 12px; font-size: 0.85rem; margin-right: 5px;" onclick="editProduct('${p.id}')">Edit</button>
                    <button class="btn btn-danger" onclick="deleteProduct('${p.id}')">Delete</button>
                </td>
            </tr>
        `).join('')
        : '<tr><td colspan="5" style="text-align:center; color:#64748b;">No products added yet.</td></tr>';

    // 3. Load Settings
    const setRes = await fetch('/api/settings');
    const settings = await setRes.json();
    document.getElementById('s-name').value = settings.storeName || '';
    document.getElementById('s-hero-title').value = settings.heroTitle || '';
    document.getElementById('s-hero-sub').value = settings.heroSubtitle || '';
    document.getElementById('s-color').value = settings.primaryColor || '#0f172a';

    // 4. Load Payment & Delivery Settings
    const payRes = await fetch('/api/admin/payment-settings', { headers: getAuthHeaders() });
    if (payRes.ok) {
        const payData = await payRes.json();
        document.getElementById('pay-inside-dhaka').value = payData.delivery?.insideDhaka ?? 60;
        document.getElementById('pay-outside-dhaka').value = payData.delivery?.outsideDhaka ?? 120;
        document.getElementById('pay-cod-enabled').checked = payData.cod?.enabled ?? true;

        document.getElementById('pay-bkash-enabled').checked = payData.bkash?.enabled ?? false;
        document.getElementById('pay-bkash-url').value = payData.bkash?.baseUrl || '';
        document.getElementById('pay-bkash-key').value = payData.bkash?.appKey || '';
        document.getElementById('pay-bkash-secret').value = payData.bkash?.appSecret || '';
        document.getElementById('pay-bkash-user').value = payData.bkash?.username || '';
        document.getElementById('pay-bkash-pass').value = payData.bkash?.password || '';

        document.getElementById('pay-nagad-enabled').checked = payData.nagad?.enabled ?? false;
        document.getElementById('pay-nagad-id').value = payData.nagad?.merchantId || '';
        document.getElementById('pay-nagad-pub').value = payData.nagad?.publicKey || '';
        document.getElementById('pay-nagad-priv').value = payData.nagad?.privateKey || '';

        document.getElementById('pay-card-enabled').checked = payData.card?.enabled ?? false;
        document.getElementById('pay-card-id').value = payData.card?.storeId || '';
        document.getElementById('pay-card-pass').value = payData.card?.storePassword || '';
        document.getElementById('pay-card-live').checked = payData.card?.isLive ?? false;
    }
}

function editProduct(id) {
    const product = allProducts.find(p => p.id === id);
    if (!product) return;

    document.getElementById('p-id').value = product.id;
    document.getElementById('p-name').value = product.name;
    document.getElementById('p-category').value = product.category || '';
    document.getElementById('p-regular-price').value = product.regularPrice || '';
    document.getElementById('p-price').value = product.price;
    document.getElementById('p-stock').value = product.stock;
    document.getElementById('p-image').value = product.image || '';
    document.getElementById('p-desc').value = product.description || '';

    document.getElementById('product-form-title').innerText = 'Edit Product';
    document.getElementById('product-submit-btn').innerText = 'Update Product';
    document.getElementById('cancel-edit-btn').style.display = 'inline-block';
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetProductForm() {
    document.getElementById('add-product-form').reset();
    document.getElementById('p-id').value = '';
    document.getElementById('product-form-title').innerText = 'Add New Product';
    document.getElementById('product-submit-btn').innerText = 'Publish Product';
    document.getElementById('cancel-edit-btn').style.display = 'none';
}

document.getElementById('add-product-form').onsubmit = async (e) => {
    e.preventDefault();
    const id = document.getElementById('p-id').value;
    const data = {
        name: document.getElementById('p-name').value,
        category: document.getElementById('p-category').value,
        regularPrice: document.getElementById('p-regular-price').value ? Number(document.getElementById('p-regular-price').value) : null,
        price: Number(document.getElementById('p-price').value),
        stock: Number(document.getElementById('p-stock').value),
        image: document.getElementById('p-image').value,
        description: document.getElementById('p-desc').value
    };

    if (id) {
        await fetch(`/api/products/${id}`, {
            method: 'PUT',
            headers: getAuthHeaders(true),
            body: JSON.stringify(data)
        });
        alert('Product updated successfully!');
    } else {
        await fetch('/api/products', {
            method: 'POST',
            headers: getAuthHeaders(true),
            body: JSON.stringify(data)
        });
        alert('Product published successfully!');
    }

    resetProductForm();
    loadAdminData();
};

async function deleteProduct(id) {
    if (!confirm('Are you sure you want to delete this product?')) return;
    await fetch(`/api/products/${id}`, { method: 'DELETE', headers: getAuthHeaders() });
    loadAdminData();
}

async function updateOrderStatus(id, newStatus) {
    await fetch(`/api/orders/${id}`, {
        method: 'PUT',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ status: newStatus })
    });
    alert(`Order ${id} status updated to ${newStatus}!`);
}

async function deleteOrder(id) {
    if (!confirm('Are you sure you want to delete this order?')) return;
    await fetch(`/api/orders/${id}`, { method: 'DELETE', headers: getAuthHeaders() });
    loadAdminData();
}

document.getElementById('add-category-form').onsubmit = async (e) => {
    e.preventDefault();
    const nameInput = document.getElementById('new-category-name');
    const res = await fetch('/api/categories', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ name: nameInput.value })
    });
    const result = await res.json();
    if (!res.ok) {
        alert(result.error || 'Failed to add category');
        return;
    }
    nameInput.value = '';
    loadAdminData();
};

async function editCategory(id, oldName) {
    const newName = prompt('Enter new category name:', oldName);
    if (!newName || newName.trim() === '' || newName.trim() === oldName) return;
    const res = await fetch(`/api/categories/${id}`, {
        method: 'PUT',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ name: newName.trim() })
    });
    const result = await res.json();
    if (!res.ok) {
        alert(result.error || 'Failed to update category');
        return;
    }
    loadAdminData();
}

async function deleteCategory(id) {
    if (!confirm('Delete this category?')) return;
    await fetch(`/api/categories/${id}`, { method: 'DELETE', headers: getAuthHeaders() });
    loadAdminData();
}

document.getElementById('settings-form').onsubmit = async (e) => {
    e.preventDefault();
    const newPassword = document.getElementById('s-new-password')?.value || '';
    const data = {
        storeName: document.getElementById('s-name').value,
        heroTitle: document.getElementById('s-hero-title').value,
        heroSubtitle: document.getElementById('s-hero-sub').value,
        primaryColor: document.getElementById('s-color').value,
        newPassword: newPassword
    };
    const res = await fetch('/api/settings', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify(data)
    });
    if (res.ok) {
        if (newPassword.trim() !== '') {
            sessionStorage.setItem('onliest_admin_pwd', newPassword.trim());
            document.getElementById('s-new-password').value = '';
        }
        alert('Store settings updated!');
    }
};

document.getElementById('payment-settings-form').onsubmit = async (e) => {
    e.preventDefault();
    const payload = {
        delivery: {
            insideDhaka: Number(document.getElementById('pay-inside-dhaka').value),
            outsideDhaka: Number(document.getElementById('pay-outside-dhaka').value)
        },
        cod: {
            enabled: document.getElementById('pay-cod-enabled').checked
        },
        bkash: {
            enabled: document.getElementById('pay-bkash-enabled').checked,
            baseUrl: document.getElementById('pay-bkash-url').value.trim(),
            appKey: document.getElementById('pay-bkash-key').value.trim(),
            appSecret: document.getElementById('pay-bkash-secret').value.trim(),
            username: document.getElementById('pay-bkash-user').value.trim(),
            password: document.getElementById('pay-bkash-pass').value.trim()
        },
        nagad: {
            enabled: document.getElementById('pay-nagad-enabled').checked,
            merchantId: document.getElementById('pay-nagad-id').value.trim(),
            publicKey: document.getElementById('pay-nagad-pub').value.trim(),
            privateKey: document.getElementById('pay-nagad-priv').value.trim()
        },
        card: {
            enabled: document.getElementById('pay-card-enabled').checked,
            storeId: document.getElementById('pay-card-id').value.trim(),
            storePassword: document.getElementById('pay-card-pass').value.trim(),
            isLive: document.getElementById('pay-card-live').checked
        }
    };

    const res = await fetch('/api/admin/payment-settings', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify(payload)
    });
    const result = await res.json();
    alert(result.message || 'Payment settings saved!');
};

checkAdminSession();
