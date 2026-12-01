
// ==========================================
// GRÁFICA PEDIDOS - NUEVA VERSIÓN
// ==========================================

const API_URL = "https://script.google.com/macros/s/AKfycbym2Qrvsgm4bez5jtzBmA92tRhoWZGTtNiVutmi2als0rQr1U4kjnFiNQuFFVptqUEN/exec";

const EMPLOYEES = [
  "Micaela",
  "Facundo",
  "Joaco",
  "Fabian"
];

const STATUSES = [
  "Pendiente",
  "En producción",
  "Terminado"
];

let orders = [];
let isLoadingOrders = false;
let requestFrame = null;

// ==========================================
// INICIALIZACIÓN
// ==========================================

function init() {
  loadEmployees();

  document.getElementById("newOrderBtn")
    .addEventListener("click", openModal);

  document.getElementById("closeModal")
    .addEventListener("click", closeModal);

  document.getElementById("cancelModal")
    .addEventListener("click", closeModal);

  document.getElementById("orderForm")
    .addEventListener("submit", saveOrder);

  document.getElementById("searchInput")
    .addEventListener("input", renderOrders);

  document.getElementById("statusFilter")
    .addEventListener("change", renderOrders);

  document.getElementById("ordersTable")
    .addEventListener("change", changeStatus);

  document.getElementById("ordersTable")
    .addEventListener("click", handleOrderActions);

  createRequestFrame();
  loadOrders();

  setInterval(loadOrders, 30000);
}

// ==========================================
// IFRAME INVISIBLE PARA ENVIAR DATOS
// ==========================================

function createRequestFrame() {
  if (requestFrame) return;

  requestFrame = document.createElement("iframe");
  requestFrame.name = "googleSheetsRequestFrame";
  requestFrame.style.display = "none";
  requestFrame.setAttribute("aria-hidden", "true");

  document.body.appendChild(requestFrame);
}

function submitFormToAppsScript(action, order) {
  return new Promise((resolve, reject) => {
    try {
      createRequestFrame();

      const form = document.createElement("form");
      form.method = "POST";
      form.action = API_URL;
      form.target = requestFrame.name;
      form.style.display = "none";

      const actionInput = document.createElement("input");
      actionInput.type = "hidden";
      actionInput.name = "action";
      actionInput.value = action;

      const orderInput = document.createElement("input");
      orderInput.type = "hidden";
      orderInput.name = "order";
      orderInput.value = JSON.stringify(order);

      form.appendChild(actionInput);
      form.appendChild(orderInput);

      document.body.appendChild(form);
      form.submit();
      form.remove();

      resolve(true);

    } catch (error) {
      reject(error);
    }
  });
}


// ==========================================
// CONSULTAR GOOGLE SHEETS (JSONP)
// ==========================================

function jsonpRequest(url) {
  return new Promise((resolve, reject) => {
    const callbackName =
      "googleSheetsCallback_" + Date.now() + "_" +
      Math.floor(Math.random() * 100000);

    const script = document.createElement("script");
    const separator = url.includes("?") ? "&" : "?";

    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error(
        "Tiempo de espera agotado al consultar Google Sheets."
      ));
    }, 20000);

    function cleanup() {
      clearTimeout(timeout);
      delete window[callbackName];
      script.remove();
    }

    window[callbackName] = data => {
      cleanup();
      resolve(data);
    };

    script.onerror = () => {
      cleanup();
      reject(new Error(
        "No se pudo conectar con Google Apps Script."
      ));
    };

    script.src = url + separator +
      "callback=" + encodeURIComponent(callbackName) +
      "&action=list&_=" + Date.now();

    document.head.appendChild(script);
  });
}

// ==========================================
// OBTENER PEDIDOS
// ==========================================

async function fetchOrdersFromSheet() {
  const response = await jsonpRequest(API_URL);

  if (!response.success) {
    throw new Error(
      response.error || "Error al consultar pedidos."
    );
  }

  return response.orders || [];
}

async function loadOrders() {
  if (isLoadingOrders) return;

  isLoadingOrders = true;

  try {
    orders = await fetchOrdersFromSheet();

    renderOrders();
    renderArchive();

  } catch (error) {
    console.error("Error de conexión:", error);

    if (orders.length === 0) {
      document.getElementById("ordersTable").innerHTML = `
        <tr>
          <td colspan="6">
            No se pudieron cargar los pedidos.
            <br>
            <small>${escapeHTML(error.message)}</small>
          </td>
        </tr>
      `;

      document.getElementById("emptyState").style.display = "none";
    }

  } finally {
    isLoadingOrders = false;
  }
}

// ==========================================
// VERIFICAR QUE SE GUARDÓ LA OPERACIÓN
// ==========================================

async function verifyOperation(action, order) {
  const maxAttempts = 10;
  const delayMs = 1000;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    await new Promise(resolve =>
      setTimeout(resolve, delayMs)
    );

    const currentOrders = await fetchOrdersFromSheet();

    if (action === "create") {
      const savedOrder = currentOrders.find(
        item => item.requestId === order.requestId
      );

      if (savedOrder) {
        orders = currentOrders;
        renderOrders();
        renderArchive();
        return true;
      }
    }

    if (action === "update") {
      const updatedOrder = currentOrders.find(
        item => item.id === order.id
      );

      if (updatedOrder && updatedOrder.status === order.status) {
        orders = currentOrders;
        renderOrders();
        renderArchive();
        return true;
      }
    }

    if (action === "togglePaid") {
      const updatedOrder = currentOrders.find(
        item => item.id === order.id
      );

      if (updatedOrder && updatedOrder.paid === order.paid) {
        orders = currentOrders;
        renderOrders();
        renderArchive();
        return true;
      }
    }

    if (action === "archive") {
      const archivedOrder = currentOrders.find(
        item => item.id === order.id
      );

      if (archivedOrder && archivedOrder.archived) {
        orders = currentOrders;
        renderOrders();
        renderArchive();
        return true;
      }
    }
  }

  return false;
}

// ==========================================
// ENVIAR DATOS A GOOGLE SHEETS
// ==========================================

async function sendOrder(action, order) {
  try {
    await submitFormToAppsScript(action, order);

    const saved = await verifyOperation(action, order);

    if (!saved) {
      throw new Error(
        "Google Sheets no confirmó el guardado. " +
        "Revisá la conexión y los permisos."
      );
    }

    return true;

  } catch (error) {
    console.error("Error al enviar:", error);

    alert(
      error.message || "No se pudo enviar la solicitud."
    );

    return false;
  }
}


// ==========================================
// EMPLEADOS
// ==========================================

function loadEmployees() {
  const select = document.getElementById("employee");

  select.innerHTML = EMPLOYEES.map(name => `
    <option value="${escapeHTML(name)}">
      ${escapeHTML(name)}
    </option>
  `).join("");
}

// ==========================================
// MODAL
// ==========================================

function openModal() {
  document.getElementById("orderForm").reset();

  document.getElementById("orderModal")
    .classList.add("open");

  document.getElementById("client").focus();
}

function closeModal() {
  document.getElementById("orderModal")
    .classList.remove("open");
}

// ==========================================
// CREAR PEDIDO
// ==========================================

async function saveOrder(event) {
  event.preventDefault();

  const order = {
    requestId: (window.crypto && crypto.randomUUID)
      ? crypto.randomUUID()
      : "req-" + Date.now() + "-" +
        Math.random().toString(36).slice(2),

    client: document.getElementById("client").value.trim(),
    phone: document.getElementById("phone").value.trim(),
    description: document.getElementById("description")
      .value.trim(),
    amount: Number(
      document.getElementById("amount").value
    ) || 0,
    employee: document.getElementById("employee").value
  };

  if (!order.client || !order.description) return;

  const button = document.querySelector(
    "#orderForm button[type='submit']"
  );

  button.disabled = true;
  button.textContent = "Guardando...";

  const success = await sendOrder("create", order);

  button.disabled = false;
  button.textContent = "Guardar pedido";

  if (success) {
    closeModal();
    document.getElementById("orderForm").reset();

    alert("¡Pedido guardado correctamente!");
  }
}

// ==========================================
// CAMBIAR ESTADO DEL TRABAJO
// ==========================================

async function changeStatus(event) {
  if (!event.target.classList.contains("status-select")) {
    return;
  }

  const id = event.target.dataset.id;
  const newStatus = event.target.value;

  if (!STATUSES.includes(newStatus)) return;

  const order = orders.find(item => item.id === id);
  if (!order) return;

  const previousStatus = order.status;

  event.target.disabled = true;

  const success = await sendOrder("update", {
    id: id,
    status: newStatus
  });

  if (!success) {
    event.target.value = previousStatus;
    await loadOrders();
  }

  event.target.disabled = false;
}

// ==========================================
// COBRAR / MARCAR NO COBRADO
// ==========================================

async function togglePaid(id) {
  const order = orders.find(item => item.id === id);

  if (!order || order.archived) return;

  const newPaidStatus = !order.paid;

  const success = await sendOrder("togglePaid", {
    id: id,
    paid: newPaidStatus
  });

  if (success) {
    alert(
      newPaidStatus
        ? "¡Pedido marcado como COBRADO!"
        : "El pedido volvió a figurar como NO COBRADO."
    );
  }
}

// ==========================================
// ARCHIVAR PEDIDO MANUALMENTE
// ==========================================

async function archiveOrder(id) {
  const order = orders.find(item => item.id === id);

  if (!order || order.archived) return;

  const confirmation = confirm(
    "¿Querés archivar este pedido?\n\n" +
    "Estará disponible en el archivo durante 72 horas. " +
    "Después se eliminará definitivamente."
  );

  if (!confirmation) return;

  const success = await sendOrder("archive", {
    id: id
  });

  if (success) {
    alert("Pedido archivado correctamente.");
  }
}

// ==========================================
// ACCIONES DE LOS BOTONES DE LA TABLA
// ==========================================

async function handleOrderActions(event) {
  const paidButton = event.target.closest(".paid-button");

  if (paidButton) {
    await togglePaid(paidButton.dataset.id);
    return;
  }

  const archiveButton = event.target.closest(".archive-button");

  if (archiveButton) {
    await archiveOrder(archiveButton.dataset.id);
  }
}


// ==========================================
// MOSTRAR PEDIDOS ACTIVOS
// ==========================================

function renderOrders() {
  const search = document.getElementById("searchInput")
    .value.toLowerCase().trim();

  const selectedStatus =
    document.getElementById("statusFilter").value;

  const activeOrders = orders.filter(
    order => !order.archived
  );

  const filtered = activeOrders.filter(order => {
    const text = [
      order.client,
      order.description,
      order.employee,
      order.phone
    ].join(" ").toLowerCase();

    return text.includes(search) &&
      (
        selectedStatus === "all" ||
        order.status === selectedStatus
      );
  });

  const table = document.getElementById("ordersTable");

  table.innerHTML = filtered.map(order => {
    const statusClass = order.status.replaceAll(" ", "-");

    return `
      <tr>
        <td>
          <strong>${escapeHTML(order.description)}</strong>
          <small>
            ${escapeHTML(order.client)} ·
            ${escapeHTML(order.phone || "Sin teléfono")}
          </small>
        </td>

        <td>${formatDate(order.createdAt)}</td>

        <td>${escapeHTML(order.employee)}</td>

        <td>${formatMoney(order.amount)}</td>

        <td>
          <select
            class="status-select status-${statusClass}"
            data-id="${escapeHTML(order.id)}">

            ${STATUSES.map(status => `
              <option
                value="${status}"
                ${order.status === status ? "selected" : ""}>
                ${status}
              </option>
            `).join("")}

          </select>
        </td>

        <td>
          <button
            type="button"
            class="paid-button ${order.paid ? "is-paid" : "is-unpaid"}"
            data-id="${escapeHTML(order.id)}">

            ${order.paid ? "Cobrado" : "No cobrado"}

          </button>
        </td>

        <td>
          <button
            type="button"
            class="archive-button"
            data-id="${escapeHTML(order.id)}">

            Archivar

          </button>
        </td>
      </tr>
    `;
  }).join("");

  document.getElementById("emptyState").style.display =
    filtered.length ? "none" : "block";

  updateCounters(activeOrders);
}

// ==========================================
// CONTADORES
// ==========================================

function updateCounters(activeOrders) {
  document.getElementById("totalCount").textContent =
    activeOrders.length;

  document.getElementById("pendingCount").textContent =
    activeOrders.filter(
      order => order.status === "Pendiente"
    ).length;

  document.getElementById("productionCount").textContent =
    activeOrders.filter(
      order => order.status === "En producción"
    ).length;

  document.getElementById("finishedCount").textContent =
    activeOrders.filter(
      order => order.status === "Terminado"
    ).length;
}

// ==========================================
// PEDIDOS ARCHIVADOS
// ==========================================

function renderArchive() {
  const archivedOrders = orders.filter(
    order => order.archived
  );

  const container = document.getElementById("archiveList");

  if (!archivedOrders.length) {
    container.innerHTML = `
      <p class="empty-state">
        Todavía no hay pedidos archivados.
      </p>
    `;
    return;
  }

  container.innerHTML = archivedOrders.map(order => `
    <div class="archive-item">
      <div>
        <strong>${escapeHTML(order.description)}</strong>
        <br>
        <small>
          ${escapeHTML(order.client)} ·
          ${escapeHTML(order.employee)}
        </small>
        <br>
        <small>
          ${order.paid ? "Cobrado" : "No cobrado"}
        </small>
      </div>

      <small>
        Archivado: ${formatDate(order.archivedAt)}
      </small>
    </div>
  `).join("");
}

// ==========================================
// UTILIDADES
// ==========================================

function formatDate(value) {
  if (!value) return "-";

  return new Date(value).toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
}

function formatMoney(amount) {
  return Number(amount || 0).toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 2
  });
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

// ==========================================
// INICIAR APLICACIÓN
// ==========================================

init();

