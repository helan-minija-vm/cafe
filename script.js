/* Brew Haven frontend. The server stores app data; the browser stores only the JWT. */
(function () {
  "use strict";

  const API_BASE = "http://localhost:5000/api";
  const TOKEN_KEY = "brewHavenToken";
  const CATEGORIES = ["All", "Coffee", "Tea", "Snacks", "Desserts"];
  const FALLBACK_IMAGE = "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=700&q=80";

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character];
    });
  }

  function safeImageUrl(value) {
    try {
      const url = new URL(value || FALLBACK_IMAGE, window.location.href);
      return url.protocol === "https:" || url.protocol === "http:" ? url.href : FALLBACK_IMAGE;
    } catch (error) {
      return FALLBACK_IMAGE;
    }
  }

  function money(amount) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    }).format(Number(amount) || 0);
  }

  // All database requests go through this helper so API errors are shown consistently.
  async function apiRequest(path, options) {
    const settings = options || {};
    const headers = { Accept: "application/json" };
    const token = localStorage.getItem(TOKEN_KEY);
    if (settings.body !== undefined) headers["Content-Type"] = "application/json";
    if (settings.auth !== false && token) headers.Authorization = "Bearer " + token;

    let response;
    try {
      response = await fetch(API_BASE + path, {
        method: settings.method || "GET",
        headers: headers,
        body: settings.body === undefined ? undefined : JSON.stringify(settings.body)
      });
    } catch (error) {
      throw new Error("Cannot reach the API at " + API_BASE + ". Start the backend and MongoDB, then try again.");
    }

    const result = await response.json().catch(function () { return {}; });
    if (!response.ok) {
      if (response.status === 401 && settings.auth !== false && token) {
        localStorage.removeItem(TOKEN_KEY);
        window.location.replace("index.html");
      }
      throw new Error(result.message || "The server returned an error (" + response.status + ").");
    }
    return result;
  }

  function getCurrentUser() {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) return null;

    try {
      const encodedPayload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      const paddedPayload = encodedPayload + "=".repeat((4 - encodedPayload.length % 4) % 4);
      const bytes = Uint8Array.from(atob(paddedPayload), function (character) {
        return character.charCodeAt(0);
      });
      const payload = JSON.parse(new TextDecoder().decode(bytes));
      if (!payload.sub || !["admin", "customer"].includes(payload.role) || payload.exp * 1000 <= Date.now()) {
        throw new Error("The saved login has expired.");
      }
      return { id: payload.sub, name: payload.name || "Cafe guest", email: payload.email || "", role: payload.role };
    } catch (error) {
      localStorage.removeItem(TOKEN_KEY);
      return null;
    }
  }

  function protectPage(requiredRole) {
    const user = getCurrentUser();
    if (!user || user.role !== requiredRole) {
      window.location.replace("index.html");
      return null;
    }
    return user;
  }

  function showApiError(error) {
    window.alert(error.message || "Something went wrong. Please try again.");
  }

  function logout() {
    localStorage.removeItem(TOKEN_KEY);
    window.location.href = "index.html";
  }

  function setupLogout() {
    document.querySelectorAll(".logout-button").forEach(function (button) {
      button.addEventListener("click", logout);
    });
  }

  function setupLogin() {
    const form = document.getElementById("login-form");
    const errorBox = document.getElementById("login-error");
    const user = getCurrentUser();
    if (user) {
      window.location.replace(user.role === "admin" ? "admin.html" : "customer.html");
      return;
    }

    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      errorBox.textContent = "";
      const email = document.getElementById("email").value.trim().toLowerCase();
      const password = document.getElementById("password").value;
      const role = document.getElementById("role").value;
      if (!email || !password) {
        errorBox.textContent = "Please enter your email and password.";
        return;
      }

      try {
        const result = await apiRequest("/auth/login", {
          method: "POST",
          auth: false,
          body: { email: email, password: password, role: role }
        });
        if (!result.token || result.role !== role) {
          throw new Error("The server returned an invalid login response.");
        }
        localStorage.setItem(TOKEN_KEY, result.token);
        window.location.href = result.role === "admin" ? "admin.html" : "customer.html";
      } catch (error) {
        errorBox.textContent = error.message;
      }
    });
  }

  function setupAdmin() {
    if (!protectPage("admin")) return;
    const form = document.getElementById("menu-form");
    const menuList = document.getElementById("admin-menu-list");
    const ordersBody = document.getElementById("admin-orders");
    let menuItems = [];

    function renderMenu() {
      document.getElementById("menu-count").textContent = menuItems.length;
      menuList.innerHTML = menuItems.map(function (item) {
        return '<article class="admin-menu-row">' +
          '<img src="' + escapeHtml(safeImageUrl(item.imageUrl)) + '" alt="" loading="lazy">' +
          '<div><strong>' + escapeHtml(item.name) + '</strong><small>' + escapeHtml(item.category) + '</small></div>' +
          '<span class="item-price">' + money(item.price) + '</span><span></span>' +
          '<div class="row-actions"><button class="text-button edit-item" data-id="' + escapeHtml(item._id) + '" type="button">Edit</button>' +
          '<button class="text-button delete delete-item" data-id="' + escapeHtml(item._id) + '" type="button">Delete</button></div></article>';
      }).join("");

      menuList.querySelectorAll(".edit-item").forEach(function (button) {
        button.addEventListener("click", function () { editMenuItem(button.dataset.id); });
      });
      menuList.querySelectorAll(".delete-item").forEach(function (button) {
        button.addEventListener("click", function () {
          deleteMenuItem(button.dataset.id).catch(showApiError);
        });
      });
    }

    async function loadMenu() {
      menuItems = await apiRequest("/menu");
      renderMenu();
    }

    function resetMenuForm() {
      form.reset();
      document.getElementById("menu-item-id").value = "";
      document.getElementById("save-menu-item").textContent = "Add item";
      document.getElementById("cancel-edit").classList.add("hidden");
    }

    function editMenuItem(id) {
      const item = menuItems.find(function (entry) { return entry._id === id; });
      if (!item) return;
      document.getElementById("menu-item-id").value = item._id;
      document.getElementById("item-name").value = item.name;
      document.getElementById("item-price").value = item.price;
      document.getElementById("item-category").value = item.category;
      document.getElementById("item-image").value = item.imageUrl || "";
      document.getElementById("save-menu-item").textContent = "Save changes";
      document.getElementById("cancel-edit").classList.remove("hidden");
      form.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    async function deleteMenuItem(id) {
      const item = menuItems.find(function (entry) { return entry._id === id; });
      if (!item || !window.confirm('Remove "' + item.name + '" from the menu?')) return;
      await apiRequest("/menu/" + encodeURIComponent(id), { method: "DELETE" });
      await loadMenu();
    }

    async function loadOrders() {
      const orders = await apiRequest("/orders");
      const empty = document.getElementById("admin-orders-empty");
      document.getElementById("total-orders").textContent = orders.length;
      const revenue = orders.filter(function (order) { return order.status === "Completed"; })
        .reduce(function (sum, order) { return sum + Number(order.total); }, 0);
      document.getElementById("total-revenue").textContent = money(revenue);
      empty.classList.toggle("hidden", orders.length > 0);
      ordersBody.innerHTML = orders.map(function (order) {
        const items = order.items.map(function (item) {
          return escapeHtml(item.name) + " × " + item.quantity;
        }).join(", ");
        const customer = order.user ? order.user.name : "Unknown customer";
        return "<tr><td><span class=\"order-number\">#" + escapeHtml(order._id.slice(-6).toUpperCase()) + "</span></td>" +
          "<td>" + escapeHtml(customer) + "</td><td>" + items + "</td><td>" + money(order.total) + "</td>" +
          "<td>" + escapeHtml(new Date(order.createdAt).toLocaleDateString()) + "</td><td><select class=\"order-status\" data-id=\"" +
          escapeHtml(order._id) + "\" aria-label=\"Order status\">" +
          ["Pending", "Preparing", "Completed"].map(function (status) {
            return '<option value="' + status + '"' + (order.status === status ? " selected" : "") + ">" + status + "</option>";
          }).join("") + "</select></td></tr>";
      }).join("");
      ordersBody.querySelectorAll(".order-status").forEach(function (select) {
        select.addEventListener("change", async function () {
          try {
            await apiRequest("/orders/" + encodeURIComponent(select.dataset.id) + "/status", {
              method: "PUT",
              body: { status: select.value }
            });
            await loadOrders();
          } catch (error) {
            showApiError(error);
            await loadOrders().catch(showApiError);
          }
        });
      });
    }

    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const name = document.getElementById("item-name").value.trim();
      const price = Number(document.getElementById("item-price").value);
      const category = document.getElementById("item-category").value;
      const imageUrl = document.getElementById("item-image").value.trim();
      if (!name || !Number.isFinite(price) || price <= 0) return;
      const id = document.getElementById("menu-item-id").value;
      const method = id ? "PUT" : "POST";
      const path = id ? "/menu/" + encodeURIComponent(id) : "/menu";
      try {
        await apiRequest(path, { method: method, body: { name: name, price: price, category: category, imageUrl: imageUrl } });
        resetMenuForm();
        await loadMenu();
      } catch (error) {
        showApiError(error);
      }
    });

    document.getElementById("cancel-edit").addEventListener("click", resetMenuForm);
    document.querySelectorAll("[data-section-link]").forEach(function (link) {
      link.addEventListener("click", function () {
        document.querySelectorAll("[data-section-link]").forEach(function (item) { item.classList.remove("active"); });
        link.classList.add("active");
      });
    });
    window.addEventListener("focus", function () {
      Promise.all([loadMenu(), loadOrders()]).catch(showApiError);
    });
    Promise.all([loadMenu(), loadOrders()]).catch(showApiError);
  }

  function setupCustomer() {
    const user = protectPage("customer");
    if (!user) return;
    document.getElementById("customer-name").textContent = user.name.split(" ")[0];
    let activeCategory = "All";
    let menuItems = [];
    let cart = [];
    const menuGrid = document.getElementById("customer-menu");
    const filters = document.getElementById("category-filters");

    function renderFilters() {
      filters.innerHTML = CATEGORIES.map(function (category) {
        return '<button type="button" class="filter-chip' + (activeCategory === category ? " active" : "") +
          '" data-category="' + category + '">' + category + "</button>";
      }).join("");
      filters.querySelectorAll(".filter-chip").forEach(function (button) {
        button.addEventListener("click", function () {
          activeCategory = button.dataset.category;
          renderFilters();
          renderMenu();
        });
      });
    }

    function renderMenu() {
      const query = document.getElementById("menu-search").value.trim().toLowerCase();
      const visible = menuItems.filter(function (item) {
        return (activeCategory === "All" || item.category === activeCategory) &&
          (item.name.toLowerCase().includes(query) || item.category.toLowerCase().includes(query));
      });
      menuGrid.innerHTML = visible.map(function (item) {
        return '<article class="menu-card"><img class="menu-card-image" src="' + escapeHtml(safeImageUrl(item.imageUrl)) +
          '" alt="' + escapeHtml(item.name) + '" loading="lazy" onerror="this.onerror=null;this.src=\'' + FALLBACK_IMAGE + '\'">' +
          '<div class="menu-card-body"><span class="menu-card-category">' + escapeHtml(item.category) + '</span><h3>' + escapeHtml(item.name) +
          '</h3><div class="menu-card-bottom"><strong>' + money(item.price) + '</strong><button class="add-to-cart" type="button" data-id="' +
          escapeHtml(item._id) + '" aria-label="Add ' + escapeHtml(item.name) + ' to bag">+</button></div></div></article>';
      }).join("");
      document.getElementById("customer-menu-empty").classList.toggle("hidden", visible.length > 0);
      menuGrid.querySelectorAll(".add-to-cart").forEach(function (button) {
        button.addEventListener("click", function () { updateCart(button.dataset.id, 1); });
      });
    }

    async function loadMenu() {
      menuItems = await apiRequest("/menu");
      renderMenu();
      renderCart();
    }

    function updateCart(itemId, change) {
      const product = menuItems.find(function (item) { return item._id === itemId; });
      if (!product) return;
      const entry = cart.find(function (item) { return item.id === itemId; });
      if (entry) entry.quantity += change;
      else if (change > 0) cart.push({ id: itemId, quantity: change });
      cart = cart.filter(function (item) { return item.quantity > 0; });
      renderCart();
    }

    function removeFromCart(itemId) {
      cart = cart.filter(function (item) { return item.id !== itemId; });
      renderCart();
    }

    function renderCart() {
      const items = cart.map(function (entry) {
        const product = menuItems.find(function (item) { return item._id === entry.id; });
        return product ? Object.assign({}, product, { quantity: entry.quantity }) : null;
      }).filter(Boolean);
      const count = items.reduce(function (sum, item) { return sum + item.quantity; }, 0);
      const total = items.reduce(function (sum, item) { return sum + Number(item.price) * item.quantity; }, 0);
      document.getElementById("cart-count").textContent = count;
      document.getElementById("cart-total").textContent = money(total);
      document.getElementById("cart-empty").classList.toggle("hidden", items.length > 0);
      document.getElementById("place-order").disabled = items.length === 0;
      document.getElementById("cart-items").innerHTML = items.map(function (item) {
        return '<div class="cart-line"><div class="cart-line-name">' + escapeHtml(item.name) +
          '<small>' + money(item.price) + " each</small></div>" +
          '<div class="quantity-control"><button type="button" data-change="-1" data-id="' + escapeHtml(item._id) +
          '" aria-label="Decrease ' + escapeHtml(item.name) + ' quantity">−</button><span>' + item.quantity +
          '</span><button type="button" data-change="1" data-id="' + escapeHtml(item._id) +
          '" aria-label="Increase ' + escapeHtml(item.name) + ' quantity">+</button></div>' +
          '<span class="cart-line-price">' + money(item.price * item.quantity) +
          '<button class="remove-item" data-remove="' + escapeHtml(item._id) + '" type="button">Remove</button></span></div>';
      }).join("");
      document.querySelectorAll(".quantity-control button").forEach(function (button) {
        button.addEventListener("click", function () {
          updateCart(button.dataset.id, Number(button.dataset.change));
        });
      });
      document.querySelectorAll(".remove-item").forEach(function (button) {
        button.addEventListener("click", function () { removeFromCart(button.dataset.remove); });
      });
    }

    async function loadCustomerOrders() {
      const orders = await apiRequest("/orders/my");
      document.getElementById("customer-orders-empty").classList.toggle("hidden", orders.length > 0);
      document.getElementById("customer-orders").innerHTML = orders.map(function (order) {
        const statusClass = ["Pending", "Preparing", "Completed"].includes(order.status) ? order.status.toLowerCase() : "";
        const details = order.items.map(function (item) {
          return escapeHtml(item.name) + " × " + item.quantity;
        }).join(", ");
        return '<article class="customer-order"><div class="customer-order-top"><strong>Order #' +
          escapeHtml(order._id.slice(-6).toUpperCase()) + '</strong><time>' +
          escapeHtml(new Date(order.createdAt).toLocaleString()) + '</time></div><p class="customer-order-detail">' +
          details + " · " + money(order.total) + '</p><span class="status-badge ' + statusClass + '">' +
          escapeHtml(order.status) + "</span></article>";
      }).join("");
    }

    document.getElementById("menu-search").addEventListener("input", renderMenu);
    document.getElementById("place-order").addEventListener("click", async function () {
      if (cart.length === 0) return;
      const button = document.getElementById("place-order");
      button.disabled = true;
      try {
        await apiRequest("/orders", {
          method: "POST",
          body: { items: cart.map(function (item) { return { menuItem: item.id, quantity: item.quantity }; }) }
        });
        cart = [];
        document.getElementById("order-message").textContent = "Order placed! We’ll get started on it soon.";
        renderCart();
        await loadCustomerOrders();
        window.setTimeout(function () { document.getElementById("order-message").textContent = ""; }, 4500);
      } catch (error) {
        showApiError(error);
        renderCart();
      }
    });

    window.addEventListener("focus", function () {
      Promise.all([loadMenu(), loadCustomerOrders()]).catch(showApiError);
    });
    renderFilters();
    Promise.all([loadMenu(), loadCustomerOrders()]).catch(showApiError);
  }

  document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll("[data-year]").forEach(function (element) {
      element.textContent = new Date().getFullYear();
    });
    setupLogout();
    const page = document.body.dataset.page;
    if (page === "login") setupLogin();
    if (page === "admin") setupAdmin();
    if (page === "customer") setupCustomer();
  });
}());
