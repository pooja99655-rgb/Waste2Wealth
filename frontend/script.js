const API = 'http://localhost:5000/api';
let capturedLat = null;
let capturedLng = null;

function getToken() { return localStorage.getItem('token'); }
function getUser() { return JSON.parse(localStorage.getItem('user')); }

// ========== TOAST ==========
function showToast(msg, type = 'success') {
  const t = document.createElement('div');
  t.className = 'toast' + (type === 'error' ? ' error' : '');
  t.innerText = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}

// ========== PHONE FORMATTER ==========
function formatPhone(num) {
  if (!num) return '';
  const cleaned = String(num).replace(/\D/g, '');
  const last10 = cleaned.slice(-10);
  return '+91 ' + last10;
}

// ========== WHATSAPP LINK ==========
function getWhatsAppLink(contact, wasteType, location) {
  const cleaned = String(contact).replace(/\D/g, '').slice(-10);
  const msg = encodeURIComponent(`Hi, I am interested in your waste listing: ${wasteType} at ${location}. Please share more details.`);
  return `https://wa.me/91${cleaned}?text=${msg}`;
}

// ========== AUTH CHECK ==========
function checkAuth(requiredRole) {
  const token = getToken();
  const user = getUser();
  if (!token || !user) { window.location.href = 'index.html'; return; }
  if (requiredRole && user.role !== requiredRole) {
    window.location.href = user.role === 'WasteManager' ? 'home.html' : 'home-industry.html';
    return;
  }
}

// ========== HASH NAVIGATION ==========
function initHashNavigation(role) {
  const defaultSections = {
    WasteManager: 'upload',
    Industry: 'browse'
  };

  function showSection(sectionId) {
    document.querySelectorAll('.section').forEach(el => el.classList.add('hidden'));
    const el = document.getElementById('section-' + sectionId);
    if (el) el.classList.remove('hidden');
    document.querySelectorAll('.nav-link').forEach(link => {
      link.classList.toggle('active', link.dataset.section === sectionId);
    });
  }

  function handleHash() {
    const hash = window.location.hash.replace('#', '') || defaultSections[role];
    showSection(hash);
  }

  handleHash();
  window.addEventListener('hashchange', handleHash);
}

// ========== LOGOUT ==========
function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.location.href = 'index.html';
}

// ========== TAB SWITCH ==========
function switchTab(tab) {
  document.getElementById('tabLogin').classList.toggle('active', tab === 'login');
  document.getElementById('tabRegister').classList.toggle('active', tab === 'register');
  document.getElementById('loginForm').classList.toggle('hidden', tab !== 'login');
  document.getElementById('registerForm').classList.toggle('hidden', tab !== 'register');
}

// ========== REGISTER ==========
async function handleRegister(e) {
  e.preventDefault();
  const contact = document.getElementById('regContact').value.trim();
  
  if (!/^[0-9]{10}$/.test(contact)) {
    showToast('Contact must be exactly 10 digits!', 'error');
    return;
  }

  const data = {
    name: document.getElementById('regName').value,
    email: document.getElementById('regEmail').value,
    password: document.getElementById('regPassword').value,
    contact: contact,
    role: document.getElementById('regRole').value
  };

  try {
    const res = await fetch(`${API}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    const result = await res.json();
    if (res.ok) {
      showToast('✅ Registration Successful! Please login.');
      switchTab('login');
      document.getElementById('registerForm').reset();
    } else { showToast(result.error, 'error'); }
  } catch (err) { showToast('Server error!', 'error'); }
}

// ========== LOGIN ==========
async function handleLogin(e) {
  e.preventDefault();
  const data = {
    email: document.getElementById('loginEmail').value,
    password: document.getElementById('loginPassword').value
  };
  try {
    const res = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    const result = await res.json();
    if (res.ok) {
      localStorage.setItem('token', result.token);
      localStorage.setItem('user', JSON.stringify(result.user));
      showToast('✅ Login Successful!');
      setTimeout(() => {
        window.location.href = result.user.role === 'WasteManager'
          ? 'home.html' : 'home-industry.html';
      }, 800);
    } else { showToast(result.error, 'error'); }
  } catch (err) { showToast('Server error!', 'error'); }
}

// ========== LIVE LOCATION (Editable + Village-level) ==========
function getLiveLocation() {
  const btn = document.getElementById('locBtn');
  const display = document.getElementById('locationDisplay');
  const locationInput = document.getElementById('location');

  if (!navigator.geolocation) {
    showToast('Geolocation not supported!', 'error');
    return;
  }

  btn.innerHTML = '<span class="loading"></span> Getting Location...';
  btn.disabled = true;

  const options = {
    enableHighAccuracy: true,
    timeout: 15000,
    maximumAge: 0
  };

  navigator.geolocation.getCurrentPosition(
    async (position) => {
      capturedLat = position.coords.latitude;
      capturedLng = position.coords.longitude;
      const accuracy = position.coords.accuracy;

      display.className = 'location-display success';
      display.innerHTML = `
        ✅ <b>GPS Captured!</b><br>
        Lat: ${capturedLat.toFixed(6)}<br>
        Lng: ${capturedLng.toFixed(6)}<br>
        Accuracy: ±${Math.round(accuracy)}m<br>
        <small>Fetching location name...</small>
      `;

      try {
        const geoRes = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=json&lat=${capturedLat}&lon=${capturedLng}&zoom=16&addressdetails=1`,
          { headers: { 'Accept': 'application/json' } }
        );

        if (!geoRes.ok) throw new Error('Reverse geocoding failed');

        const geoData = await geoRes.json();
        const addr = geoData.address || {};

        const village = addr.village || addr.hamlet || addr.suburb || 
                        addr.neighbourhood || addr.quarter || '';
        const town = addr.town || addr.city_district || addr.municipality || '';
        const city = addr.city || addr.county || addr.state_district || '';
        const state = addr.state || '';
        const postcode = addr.postcode || '';

        let parts = [];
        if (village) parts.push(village);
        if (town && town !== village) parts.push(town);
        if (city && city !== town && city !== village) parts.push(city);
        if (state) parts.push(state);

        const fullLocation = parts.length > 0 ? parts.join(', ') : 'Unknown Location';
        const shortLocation = village || town || city || 'Unknown';

        locationInput.value = fullLocation;
        locationInput.readOnly = true;

        display.className = 'location-display success';
        display.innerHTML = `
          ✅ <b>Location Verified!</b><br>
          📍 <b>${fullLocation}</b><br>
          ${postcode ? `📮 ${postcode}<br>` : ''}
          Lat: ${capturedLat.toFixed(6)}, Lng: ${capturedLng.toFixed(6)}<br>
          Accuracy: ±${Math.round(accuracy)}m<br>
          <a href="https://www.google.com/maps?q=${capturedLat},${capturedLng}" 
             target="_blank">🗺️ Verify on Google Maps</a><br>
          <small style="color:#666;">Wrong name? Click 📝 Edit Location.</small>
        `;

        btn.innerHTML = '📍 Location Verified ✓';
        btn.disabled = false;

        addEditLocationButton();
        showToast(`📍 ${shortLocation}`);
      } catch (err) {
        locationInput.readOnly = false;
        locationInput.placeholder = 'Enter village/town name manually';
        locationInput.focus();

        display.className = 'location-display';
        display.innerHTML = `
          ⚠️ <b>GPS Captured, but name fetch failed</b><br>
          Lat: ${capturedLat.toFixed(6)}, Lng: ${capturedLng.toFixed(6)}<br>
          <small>Please enter village name manually.</small>
        `;

        btn.innerHTML = '📍 GPS Captured ✓';
        btn.disabled = false;
        showToast('Enter location manually', 'error');
      }
    },
    (error) => {
      let msg = 'Location error!';
      if (error.code === 1) msg = 'Permission denied. Allow location.';
      else if (error.code === 2) msg = 'Position unavailable. Check GPS.';
      else if (error.code === 3) msg = 'Timeout. Try again.';

      display.className = 'location-display';
      display.innerHTML = `❌ ${msg}`;
      btn.innerHTML = '📍 Get My Live Location';
      btn.disabled = false;
      showToast(msg, 'error');
    },
    options
  );
}

// ========== EDIT LOCATION BUTTON ==========
function addEditLocationButton() {
  const oldBtn = document.getElementById('editLocBtn');
  if (oldBtn) oldBtn.remove();

  const locationInput = document.getElementById('location');
  if (!locationInput) return;

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.id = 'editLocBtn';
  editBtn.className = 'btn btn-edit-location';
  editBtn.innerHTML = '📝 Edit Location';
  editBtn.onclick = () => {
    locationInput.readOnly = false;
    locationInput.style.background = '#FFF8E1';
    locationInput.focus();
    locationInput.select();
    showToast('Edit location name, then click anywhere');
  };

  locationInput.parentNode.insertBefore(editBtn, locationInput.nextSibling);
}

// ========== UPLOAD WASTE ==========
async function handleUpload(e) {
  e.preventDefault();
  const location = document.getElementById('location').value.trim();
  const wasteType = document.getElementById('wasteType').value;
  const weight = document.getElementById('weight').value;
  const price = document.getElementById('price').value;
  const imageFile = document.getElementById('imageFile').files[0];

  if (!location || !wasteType || !weight || !price) { showToast('Fill all fields!', 'error'); return; }
  if (capturedLat === null || capturedLng === null) { showToast('Capture location first!', 'error'); return; }
  if (!imageFile) { showToast('Select an image!', 'error'); return; }

  const formData = new FormData();
  formData.append('location', location);
  formData.append('latitude', capturedLat);
  formData.append('longitude', capturedLng);
  formData.append('wasteType', wasteType);
  formData.append('weight', weight + ' kg');
  formData.append('price', '₹' + price);
  formData.append('image', imageFile);

  try {
    const res = await fetch(`${API}/waste/upload`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${getToken()}` },
      body: formData
    });
    const result = await res.json();
    if (res.ok) {
      showToast('✅ Waste Uploaded!');
      document.getElementById('uploadForm').reset();
      capturedLat = null; capturedLng = null;
      document.getElementById('locationDisplay').className = 'location-display';
      document.getElementById('locationDisplay').innerHTML = 'No location captured yet.';
      document.getElementById('locBtn').innerHTML = '📍 Get My Live Location';
      const editBtn = document.getElementById('editLocBtn');
      if (editBtn) editBtn.remove();
      loadMyWaste();
    } else { showToast(result.error, 'error'); }
  } catch (err) { showToast('Upload failed!', 'error'); }
}

// ========== MY WASTE ==========
async function loadMyWaste() {
  const list = document.getElementById('myWasteList');
  if (!list) return;
  try {
    const res = await fetch(`${API}/waste/my`, {
      headers: { 'Authorization': `Bearer ${getToken()}` }
    });
    const waste = await res.json();
    if (waste.length === 0) {
      list.innerHTML = '<div class="empty">No waste uploaded yet. 📤</div>';
      return;
    }
    list.innerHTML = waste.map(w => `
      <div class="waste-item">
        <img src="${w.image}" alt="${w.waste_type}" 
             onerror="this.src='https://via.placeholder.com/300x180/2E7D32/FFFFFF?text=${w.waste_type}'">
        <div class="info">
          <h3>${w.waste_type} 
            <span class="badge ${w.status === 'Sold' ? 'badge-sold' : ''}">${w.status}</span>
          </h3>
          <p>📍 ${w.location}</p>
          <p>⚖️ ${w.weight}</p>
          <p class="price">💰 ${w.price}</p>
          ${w.status === 'Sold' && w.buyer_name ? `<p style="color:#2E7D32;">✅ Sold to: ${w.buyer_name}</p>` : ''}
          <a href="https://www.google.com/maps?q=${w.latitude},${w.longitude}" 
             target="_blank" class="map-btn">🗺️ View Location Map</a>
          ${w.status === 'Available' ? 
            `<button class="btn buy-btn" onclick="markAsSold(${w.id})">🔒 Mark as Sold</button>` : ''}
        </div>
      </div>
    `).join('');
  } catch (err) { showToast('Failed to load', 'error'); }
}

// ========== MARK AS SOLD ==========
async function markAsSold(id) {
  if (!confirm('Mark this waste as SOLD?')) return;
  try {
    const res = await fetch(`${API}/waste/mark-sold/${id}`, {
      method: 'PUT',
      headers: { 'Authorization': `Bearer ${getToken()}` }
    });
    const result = await res.json();
    if (res.ok) { showToast('✅ Marked as Sold!'); loadMyWaste(); }
    else { showToast(result.error, 'error'); }
  } catch (err) { showToast('Failed!', 'error'); }
}

// ========== LOCATION FILTER ==========
async function loadLocationFilter() {
  try {
    const res = await fetch(`${API}/waste/all`, {
      headers: { 'Authorization': `Bearer ${getToken()}` }
    });
    const waste = await res.json();
    const locations = [...new Set(waste.map(w => w.location))];
    const select = document.getElementById('filterLocation');
    if (!select) return;
    select.innerHTML = '<option value="">All Locations</option>' +
      locations.map(l => `<option>${l}</option>`).join('');
  } catch (err) {}
}

// ========== INDUSTRY WASTE LIST ==========
async function loadIndustryWaste() {
  const list = document.getElementById('industryWasteList');
  if (!list) return;
  const fLoc = document.getElementById('filterLocation')?.value || '';
  const fType = document.getElementById('filterType')?.value || '';

  try {
    const res = await fetch(`${API}/waste/all`, {
      headers: { 'Authorization': `Bearer ${getToken()}` }
    });
    let waste = await res.json();
    if (fLoc) waste = waste.filter(w => w.location === fLoc);
    if (fType) waste = waste.filter(w => w.waste_type === fType);

    if (waste.length === 0) {
      list.innerHTML = '<div class="empty">No waste available. 🔍</div>';
      return;
    }
    list.innerHTML = waste.map(w => `
      <div class="waste-item">
        <img src="${w.image}" alt="${w.waste_type}" 
             onerror="this.src='https://via.placeholder.com/300x180/2E7D32/FFFFFF?text=${w.waste_type}'">
        <div class="info">
          <h3>${w.waste_type}</h3>
          <p>📍 ${w.location}</p>
          <p>⚖️ ${w.weight}</p>
          <p class="price">💰 ${w.price}</p>
          <p style="font-size:12px;color:#999;">By: ${w.uploaded_by_name}</p>
          <a href="${getWhatsAppLink(w.contact, w.waste_type, w.location)}" 
             target="_blank" class="contact-btn">
             💬 WhatsApp: ${formatPhone(w.contact)}
          </a>
          <a href="https://www.google.com/maps?q=${w.latitude},${w.longitude}" 
             target="_blank" class="map-btn">🗺️ Live Location Map</a>
          <button class="btn buy-btn" onclick="buyWaste(${w.id})">🛒 Buy Now</button>
        </div>
      </div>
    `).join('');
  } catch (err) { showToast('Failed to load', 'error'); }
}

// ========== BUY WASTE ==========
async function buyWaste(id) {
  if (!confirm('Confirm purchase?')) return;
  try {
    const res = await fetch(`${API}/waste/buy/${id}`, {
      method: 'PUT',
      headers: { 'Authorization': `Bearer ${getToken()}` }
    });
    const result = await res.json();
    if (res.ok) {
      showToast('✅ Purchase Successful!');
      loadIndustryWaste();
      loadTransactions(true);
    } else { showToast(result.error, 'error'); }
  } catch (err) { showToast('Purchase failed!', 'error'); }
}

// ========== TRANSACTIONS ==========
async function loadTransactions(allTime = false) {
  const list = document.getElementById('transactionList');
  const totalDiv = document.getElementById('totalDisplay');
  if (!list) return;

  const fromDateEl = document.getElementById('fromDate');
  const toDateEl = document.getElementById('toDate');

  let url = `${API}/waste/transactions/history`;
  const params = new URLSearchParams();

  if (allTime) {
    if (fromDateEl) fromDateEl.value = '';
    if (toDateEl) toDateEl.value = '';
  } else {
    const from = fromDateEl?.value;
    const to = toDateEl?.value;

    if (!from && !to) {
      showToast('Please select start and end dates', 'error');
      return;
    }

    if (from) params.append('from', from);
    if (to) params.append('to', to);

    if (params.toString()) {
      url += '?' + params.toString();
    }
  }

  try {
    const res = await fetch(url, {
      headers: { 'Authorization': `Bearer ${getToken()}` }
    });
    const data = await res.json();

    if (data.transactions.length === 0) {
      totalDiv.innerHTML = `
        <div class="total-box">
          <span>📊 Total: <b>0</b></span>
          <span>💰 Total: <b>₹0</b></span>
        </div>
      `;
      list.innerHTML = '<div class="empty">No transactions in this date range. 💰</div>';
      return;
    }

    const user = getUser();
    const isManager = user.role === 'WasteManager';

    totalDiv.innerHTML = `
      <div class="total-box">
        <span>📊 Total ${isManager ? 'Transactions' : 'Purchases'}: <b>${data.count}</b></span>
        <span>💰 Total ${isManager ? 'Revenue' : 'Spent'}: <b>₹${data.total.toLocaleString()}</b></span>
      </div>
    `;

    list.innerHTML = data.transactions.map(t => `
      <div class="transaction-item">
        <div class="trans-header">
          <span class="trans-date">📅 ${new Date(t.transaction_date).toLocaleString()}</span>
          <span class="trans-amount">💰 ${t.price}</span>
        </div>
        <div class="trans-details">
          <p>🗑️ <b>${t.waste_type}</b> — ${t.weight}</p>
          <p>📍 ${t.location}</p>
          <p>${isManager 
            ? `🏭 Buyer: ${t.buyer_name}` 
            : `🏛️ Seller: ${t.seller_name}`}</p>
        </div>
      </div>
    `).join('');
  } catch (err) { showToast('Failed to load transactions', 'error'); }
}

// ========== DATE FILTER PRESETS (Timezone-Aware - IST Safe) ==========
function setToday() {
  // Local date (IST-safe) - NOT toISOString (which uses UTC)
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const today = `${year}-${month}-${day}`;

  const fromEl = document.getElementById('fromDate');
  const toEl = document.getElementById('toDate');
  if (fromEl) fromEl.value = today;
  if (toEl) toEl.value = today;
  loadTransactions();
}

function setThisMonth() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();

  // First day of month (local)
  const first = `${year}-${String(month + 1).padStart(2, '0')}-01`;

  // Last day of month (local)
  const lastDay = new Date(year, month + 1, 0).getDate();
  const last = `${year}-${String(month + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

  const fromEl = document.getElementById('fromDate');
  const toEl = document.getElementById('toDate');
  if (fromEl) fromEl.value = first;
  if (toEl) toEl.value = last;
  loadTransactions();
}

// ========== HOME STATS (Manager) ==========
async function loadHomeStats() {
  const user = getUser();
  document.getElementById('profileName').innerText = user.name;
  document.getElementById('profileEmail').innerText = user.email;
  document.getElementById('profileContact').innerText = formatPhone(user.contact);
  document.getElementById('profileRole').innerText = user.role;

  try {
    const res = await fetch(`${API}/waste/my`, {
      headers: { 'Authorization': `Bearer ${getToken()}` }
    });
    const waste = await res.json();
    document.getElementById('totalUploads').innerText = waste.length;
    document.getElementById('totalSold').innerText = waste.filter(w => w.status === 'Sold').length;
    document.getElementById('totalAvailable').innerText = waste.filter(w => w.status === 'Available').length;

    const tRes = await fetch(`${API}/waste/transactions/history`, {
      headers: { 'Authorization': `Bearer ${getToken()}` }
    });
    const tData = await tRes.json();
    document.getElementById('totalRevenue').innerText = '₹' + tData.total.toLocaleString();
  } catch (err) { console.error(err); }
}

// ========== HOME STATS (Industry) ==========
async function loadIndustryStats() {
  const user = getUser();
  document.getElementById('profileName').innerText = user.name;
  document.getElementById('profileEmail').innerText = user.email;
  document.getElementById('profileContact').innerText = formatPhone(user.contact);
  document.getElementById('profileRole').innerText = user.role;

  try {
    const tRes = await fetch(`${API}/waste/transactions/history`, {
      headers: { 'Authorization': `Bearer ${getToken()}` }
    });
    const tData = await tRes.json();
    document.getElementById('totalPurchases').innerText = tData.count;
    document.getElementById('totalSpent').innerText = '₹' + tData.total.toLocaleString();
  } catch (err) { console.error(err); }
}