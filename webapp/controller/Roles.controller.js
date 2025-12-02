sap.ui.define(
	[
		"sap/ui/core/mvc/Controller",
		"sap/m/MessageToast",
		"sap/m/MessageBox",
		"sap/ui/model/json/JSONModel",
	],

	function (Controller, MessageToast, MessageBox, JSONModel) {
		"use strict";
		//CORREGIR ESTO
		return Controller.extend("com.my.users.controller.Roles", {
			_sBaseUrl: "https://gadev-usuarios.onrender.com/api",

			_getApiParams: function () {
				const sDBType =
					this._oAppModel?.getProperty("/databaseType") || "MongoDB";
				return `DBServer=${sDBType}&LoggedUser=AQUIZARE`;
			},
			// Para APLICACIONES
			_getApiParamsApps: function () {
				const sDBType =
					this._oAppModel?.getProperty("/databaseType") || "MongoDB";
				return `dbserver=${sDBType}&LoggedUser=AQUIZARE`;
			},
			onInit: function () {
				this._oAppModel = this.getOwnerComponent().getModel("appModel");
				this._filterType = "ALL"; // Filtro por defecto

				const viewModel = new JSONModel({
					selectedRole: null,
					selectedApp: null,
					dialogTitle: "", // Ya no es necesario
					dialogTitleApp: "",
					form: { ROLEID: "", ROLENAME: "", DESCRIPTION: "" }, // Se usa para Crear y Editar
					formApp: { APPID: "", NAME: "", ROLENAME: "" },
				});
				this.getView().setModel(viewModel, "viewModel");
				this._appsLoaded = false; //
				this._rolesLoaded = false; //
				this._getAllRoles();
				this._getAllApplications();
			},

			//---------------------------------
			_checkReady: function () {
				if (this.rolesLoaded && this.appsLoaded) {
					console.log("Roles y aplicaciones listas.");
					this.onRoleSelectionChange({
						getSource: () => this.byId("tablaRoles"),
					});
				}
			},

			//---------------------------------------
			// ============================================================
			// FORMATTERS — Estado del Rol (Texto y Color)
			// ============================================================
			formatStateText: function (state) {
				if (!state) return "";
				return state.toUpperCase(); // NUEVO / EDITADO
			},

			formatStateColor: function (state) {
				if (!state) return "None";

				switch (state.toLowerCase()) {
					case "nuevo":
						return "Success"; // Verde
					case "editado":
						return "Warning"; // Naranja
					default:
						return "None";
				}
			},

			// ============================================================
			// CARGA DE ROLES
			// ============================================================

			_getAllRoles: async function () {
				try {
					const response = await fetch(
						`${
							this._sBaseUrl
						}/roles/crud?ProcessType=getAll&${this._getApiParams()}`,
						{
							method: "POST",
							headers: { "Content-Type": "application/json" },
						}
					);

					const data = await response.json();
					console.log("Roles RAW:", data);

					// Obtención de roles (misma lógica que ya tienes)
					let roles = data?.value?.[0]?.data?.[0]?.dataRes || [];

					// AGREGAR PROPIEDAD STATE SI NO EXISTE
					roles = roles.map((r) => ({
						...r,
						STATE: r.STATE || "", // Si backend NO lo envía, lo dejamos vacío
					}));

					// Modelos
					const model = new JSONModel({ value: roles });
					this.getView().setModel(model, "roles");

					// Copia original para filtros
					this.getView().setModel(
						new JSONModel({ value: roles }),
						"rolesOriginal"
					);

					this._rolesLoaded = true;
					this._checkReady();
				} catch (err) {
					MessageToast.show("Error cargando roles");
				}

				this._rolesLoaded = true;

				// Ordenar automáticamente al cargar
				this._sortRoles();
			},

			// ============================================================
			// CARGA DE APLICACIONES
			// ============================================================

			_getAllApplications: function () {
				const that = this;

				this.byId("tblApplications").setBusy(true);

				const url = `${
					this._sBaseUrl
				}/application/crud?ProcessType=getAplications&${this._getApiParamsApps()}`;

				return fetch(url, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({}),
				})
					.then((response) => {
						if (!response.ok) throw new Error("HTTP error " + response.status);
						return response.json();
					})
					.then((data) => {
						console.log("Aplicaciones cargadas:", data);

						// Extraer los datos según tu backend
						const apps =
							data?.dataPaso?.dataRes ||
							data?.data?.[0]?.dataRes ||
							data?.dataRes ||
							[];

						const appsModel = new sap.ui.model.json.JSONModel(apps);
						const appsOriginal = new sap.ui.model.json.JSONModel(apps);

						that.getView().setModel(appsModel, "filteredApps"); // ← La tabla usa este
						that.getView().setModel(appsOriginal, "appsOriginal"); // ← Respaldo original
						that._sortApps(); // ← AHORA SI FUNCIONA

						that._appsLoaded = true;
						that._checkReady();
					})
					.catch((err) => {
						console.error("Error al obtener aplicaciones:", err);
						//sap.m.MessageToast.show("Error al obtener aplicaciones");
					})
					.finally(() => {
						that.byId("tblApplications").setBusy(false);
					});
			},

			// ============================================================
			// SELECCIÓN DE ROL (Sincronización de Checkboxes)
			// ============================================================
			onRoleSelectionChange: function (oEvent) {
				if (!this._appsLoaded) return;

				const tbl = oEvent.getSource();
				const idx = tbl.getSelectedIndex();

				if (idx === -1) {
					this.getView()
						.getModel("viewModel")
						.setProperty("/selectedRole", null);
					this.getView().getModel("filteredApps").setData([]);
					return;
				}

				const ctx = tbl.getContextByIndex(idx);
				const role = ctx.getObject();

				// Guardamos el rol seleccionado
				this.getView().getModel("viewModel").setProperty("/selectedRole", role);

				// LLAMAMOS A LA FUNCIÓN CENTRAL
				// Esto calculará las asignaciones, aplicará filtros y ordenará
				this._applyAppFilters();
			},
			// ============================================================
			// SELECCIÓN DE APP
			// ============================================================

			onAppSelectionChange: function (oEvent) {
				const tbl = oEvent.getSource();
				const ctx = tbl.getContextByIndex(tbl.getSelectedIndex());
				if (!ctx) {
					this.getView()
						.getModel("viewModel")
						.setProperty("/selectedApp", null);
					return;
				}
				const app = ctx.getObject();
				this.getView().getModel("viewModel").setProperty("/selectedApp", app);
			},

			// ============================================================
			// ASIGNACIÓN / DESASIGNACIÓN DE APPS (Checkbox)
			// ============================================================
			onAppToggle: async function (oEvent) {
				const bSelected = oEvent.getParameter("selected"); // true (marcar) | false (desmarcar)

				// 1. Obtener contextos
				const oCtx = oEvent.getSource().getBindingContext("filteredApps");
				const oApp = oCtx.getObject();
				const oRole = this.getView()
					.getModel("viewModel")
					.getProperty("/selectedRole");

				// 2. Validación de seguridad
				if (!oRole) {
					oEvent.getSource().setSelected(!bSelected); // Revertir visualmente
					return sap.m.MessageToast.show("No hay un rol seleccionado.");
				}

				// 3. Construcción del Body (Es igual para Add y Remove)
				const body = {
					rol: {
						ROLEID: oRole.ROLEID,
						PROCESS: [
							{
								PROCESSID: oApp.APPID,
								NAMEAPP: oApp.APPID,
							},
						],
					},
				};

				// 4. Definir URL y Acción según el estado del checkbox
				let sProcessType = "";
				let sSuccessMessage = "";

				if (bSelected) {
					sProcessType = "addProcessRol"; // API para agregar
					sSuccessMessage = `Aplicación "${oApp.NAME}" agregada al rol.`;
				} else {
					sProcessType = "removeProcess"; // API para eliminar
					sSuccessMessage = `Aplicación "${oApp.NAME}" eliminada del rol.`;
				}

				const url = `${
					this._sBaseUrl
				}/roles/crud?ProcessType=${sProcessType}&${this._getApiParams()}`;

				// 5. Llamada a la API
				try {
					this.getView().setBusy(true);

					console.log(`Enviando ${sProcessType}:`, body);

					const response = await fetch(url, {
						method: "POST",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify(body),
					});

					if (!response.ok) {
						const errText = await response.text();
						throw new Error(errText);
					}

					const data = await response.json();
					console.log("Respuesta API:", data);

					sap.m.MessageToast.show(sSuccessMessage);

					// 6. ACTUALIZAR MODELO LOCAL (Importante para mantener sincronía sin recargar todo)
					if (!oRole.PROCESS) {
						oRole.PROCESS = [];
					}

					if (bSelected) {
						oRole.PROCESS.push({ PROCESSID: oApp.APPID, NAMEAPP: oApp.APPID });
					} else {
						oRole.PROCESS = oRole.PROCESS.filter(
							(p) => p.PROCESSID !== oApp.APPID
						);
					}

					this.getView().getModel("viewModel").refresh();

					// AGREGAR ESTO: Recalcular filtros y orden
					this._applyAppFilters();

					// Refrescamos el viewModel para que 'selectedRole' tenga la info actualizada
					this.getView().getModel("viewModel").refresh();
				} catch (err) {
					console.error("Error en asignación/desasignación:", err);
					sap.m.MessageBox.error(
						`Error al procesar la solicitud: ${err.message}`
					);

					// 7. REVERTIR CHECKBOX si falló la API
					// Volvemos el checkbox a como estaba antes del clic para no confundir al usuario
					oEvent.getSource().setSelected(!bSelected);

					// Actualizamos la propiedad en el modelo de la tabla para asegurar consistencia
					this.getView()
						.getModel("filteredApps")
						.setProperty(oCtx.getPath() + "/Asignada", !bSelected);
				} finally {
					this.getView().setBusy(false);
				}
			},

			// ============================================================
			// SEARCH ROLES
			// ============================================================

			onSearchRoles: function (oEvent) {
				const value = oEvent.getParameter("newValue").toLowerCase();

				const original =
					this.getView().getModel("rolesOriginal").getProperty("/value") || [];

				// Si no hay texto, restaurar todo y ordenar
				if (!value) {
					this.getView().getModel("roles").setProperty("/value", original);
					this._sortRoles();
					return;
				}

				// Filtrar por cualquier campo (o si quieres solo ROLENAME y DESCRIPTION)
				const filtrado = original.filter((r) =>
					Object.values(r).join(" ").toLowerCase().includes(value)
				);

				this.getView().getModel("roles").setProperty("/value", filtrado);

				// Aplicar el orden después de filtrar
				this._sortRoles();
			},

			// ============================================================
			// SEARCH APPS
			// ============================================================
			onSearchApps: function (oEvent) {
				const value = (oEvent.getParameter("newValue") || "").toLowerCase();

				const original =
					this.getView().getModel("appsOriginal").getData() || [];

				const filteredModel = this.getView().getModel("filteredApps");

				// Si no hay texto, restauramos todo
				if (!value) {
					filteredModel.setData(original);
					return;
				}

				// Filtrar por: APPID, NAME, DESCRIPTION
				const filtered = original.filter(
					(app) =>
						(app.APPID || "").toLowerCase().includes(value) ||
						(app.NAME || "").toLowerCase().includes(value) ||
						(app.DESCRIPTION || "").toLowerCase().includes(value)
				);

				filteredModel.setData(filtered);
			},

			//================================================================
			// Método para ORDENAR ROLES
			_sortRoles: function () {
				const sortKey = this.byId("cbFilterType").getSelectedKey();
				// ROLEID | ROLENAME

				const model = this.getView().getModel("roles");
				const roles = model.getProperty("/value") || [];

				// Clonar para no mutar directamente
				const sorted = [...roles].sort((a, b) => {
					const x = (a[sortKey] || "").toString().toLowerCase();
					const y = (b[sortKey] || "").toString().toLowerCase();
					return x.localeCompare(y);
				});

				model.setProperty("/value", sorted);
			},

			//=============================================================
			// Método para Ordenar cuando el usuario seleccione en el combo
			onFilterTypeChange: function () {
				this._sortRoles(); // aplicar orden
			},

			//=========================================================================
			// Método para ordenar aplicaciones alfabeticamente (falta colocar si estan asignadas o no)
			_sortApps: function () {
				const model = this.getView().getModel("filteredApps");
				const apps = model.getData() || [];

				const sorted = [...apps].sort((a, b) => {
					const x = (a.NAME || "").toLowerCase();
					const y = (b.NAME || "").toLowerCase();
					return x.localeCompare(y);
				});

				model.setData(sorted);
			},

			// Método para Ordenar cuando el usuario seleccione en el combo
			onSortApps: function () {
				this._sortApps();
			},

			//=============================================================
			//Método para abrir el Dialog de la info en Roles

			onOpenInfo: function () {
				const role = this.getView()
					.getModel("viewModel")
					.getProperty("/selectedRole");

				if (!role) {
					sap.m.MessageToast.show("Seleccione un rol para ver su información");
					return;
				}

				const vm = this.getView().getModel("viewModel");

				vm.setProperty("/info", {
					ROLEID: role.ROLEID,
					ROLENAME: role.ROLENAME,
					DESCRIPTION: role.DESCRIPTION,
					ACTIVED: role.ACTIVED ? "Activo" : "Inactivo",
				});

				this.byId("dialogInfoRol").open();
			},

			//=====================================================
			// Método para abrir el dialogo de la info de aplicaciones

			onOpenInfoApp: function () {
				const app = this.getView()
					.getModel("viewModel")
					.getProperty("/selectedApp");

				if (!app) {
					sap.m.MessageToast.show(
						"Seleccione una aplicación para ver su información"
					);
					return;
				}

				const vm = this.getView().getModel("viewModel");

				vm.setProperty("/infoApp", {
					APPID: app.APPID,
					NAME: app.NAME,
					DESCRIPTION: app.DESCRIPTION || "Sin descripción",
					Asignada: app.Asignada ? "Sí" : "No",
				});

				this.byId("dialogInfoApp").open();
			},

			// ============================================================
			// UTILITY: Genera un ROLEID simple (si es necesario)
			// ============================================================
			_generateRoleId: function (roleName) {
				if (!roleName) return "";

				// 1. Convertir a mayúsculas
				let clean = roleName.toUpperCase();

				// 2. Eliminar todo lo que NO sea A-Z o 0-9
				clean = clean.replace(/[^A-Z0-9]/g, "");

				// 3. Limitar a 15 caracteres
				clean = clean.substring(0, 15);

				return "ROL_" + clean;
			},

			//=======================================================
			//Método para analizar ROLEID en tiempo REAL
			//=======================================================
			onRoleIdLiveChange: function (oEvent) {
				const value = oEvent.getParameter("value");

				// Solo letras, números y _
				const validRegex = /^[A-Z0-9_]*$/i;

				if (!validRegex.test(value)) {
					sap.m.MessageToast.show("El ROLEID no permite caracteres especiales");

					// Limpia caracteres inválidos automáticamente
					const clean = value.replace(/[^A-Za-z0-9_]/g, "");

					// Actualizar el modelo
					const vm = this.getView().getModel("viewModel");
					vm.setProperty("/form/ROLEID", clean);
				}
			},

			//============================================================
			// UTILITY: Construye el body JSON para Crear y Editar
			//============================================================
			_buildRoleBody: function (form, isCreation = false) {
				// El body solo necesita el objeto 'rol' con los campos
				const body = {
					rol: {
						ROLEID: form.ROLEID,
						ROLENAME: form.ROLENAME,
						DESCRIPTION: form.DESCRIPTION || "",
						ACTIVED: form.ACTIVED,
						DELETED: form.DELETED,
					},
				};

				// El proceso (PROCESS) solo se incluye al crear o al actualizar aplicaciones (que no es esta función)
				if (isCreation && form.PROCESS) {
					body.rol.PROCESS = form.PROCESS;
				}

				return body;
			},

			// ============================================================
			// CRUD ROLES — Crear (Paso 1: Abrir Diálogo)
			// ============================================================
			onOpenCrear: function () {
				const vm = this.getView().getModel("viewModel");

				// Inicializamos el form con valores por defecto que el backend espera
				vm.setProperty("/form", {
					ROLEID: "",
					ROLENAME: "",
					DESCRIPTION: "",
					ACTIVED: true,
					DELETED: false,
					PROCESS: [],
				});

				this.byId("roleDialog").open(); //  Abre el diálogo de CREACIÓN
			},

			// ============================================================
			// CRUD ROLES — Guardar (Paso 2: Confirmar Creación)
			// ============================================================
			onCrearRol: async function () {
				const vm = this.getView().getModel("viewModel");
				const form = vm.getProperty("/form");

				// Validación
				if (!form.ROLENAME) {
					return sap.m.MessageBox.error("El nombre del rol es obligatorio.");
				}

				// Si el usuario no escribió ROLEID → generar uno
				if (!form.ROLEID) {
					form.ROLEID = this._generateRoleId(form.ROLENAME);
				}

				// VALIDACIÓN ROLEID → Solo letras, números y _
				const validRoleIdRegex = /^[A-Z0-9_]+$/i;

				if (!validRoleIdRegex.test(form.ROLEID)) {
					return sap.m.MessageBox.error(
						"El ROLEID no permite caracteres especiales. Solo letras, números y guión bajo (_)."
					);
				}

				form.STATE = "nuevo"; //estado a la creación de roles
				// Construcción del body
				const body = this._buildRoleBody(form, true);

				console.log(" BODY FINAL ENVIADO (CREAR):", body);

				const url = `${
					this._sBaseUrl
				}/roles/crud?ProcessType=postRol&${this._getApiParams()}`;

				try {
					const res = await fetch(url, {
						method: "POST",
						headers: {
							"Content-Type": "application/json",
						},
						body: JSON.stringify(body),
					});

					if (!res.ok) {
						const errorData = await res.json();
						console.error("Error API:", errorData);
						throw new Error(errorData?.error?.message || "Error al crear rol");
					}

					const data = await res.json();
					console.log("CREATE OK:", data);

					sap.m.MessageToast.show("Rol creado correctamente");

					this.byId("roleDialog").close();
					this._getAllRoles();
				} catch (err) {
					console.error("Error creando rol:", err);
					sap.m.MessageBox.error(`No se pudo crear el rol: ${err.message}`);
				}
			},

			// ============================================================
			// CRUD ROLES — Editar (Paso 1: Abrir Diálogo)
			// ============================================================
			onOpenEditar: function () {
				const role = this.getView()
					.getModel("viewModel")
					.getProperty("/selectedRole");
				if (!role) return;

				const vm = this.getView().getModel("viewModel");

				// Clonamos el objeto seleccionado para edición y lo cargamos en el formulario
				vm.setProperty("/form", { ...role });

				this.byId("dialogEditarRol").open(); //Abre el diálogo de EDICIÓN
			},

			//============================================================
			//CRUD ROL Guardar (Paso 2: Confirmar Edición)
			//============================================================
			onEditarRol: async function () {
				//Renombrado de onEditRoleConfirm
				const vm = this.getView().getModel("viewModel");
				const form = vm.getProperty("/form");

				// Validación básica
				if (!form.ROLEID) {
					sap.m.MessageBox.error("ROLEID es obligatorio para la edición.");
					return;
				}

				// Marcar como editado
				form.STATE = "Editado"; // 🟧 Etiqueta en tabla
				//USAMOS FUNCIÓN UNIFICADA para generar el body
				const body = this._buildRoleBody(form, false);

				console.log("BODY FINAL ENVIADO (EDITAR):", body);

				const url = `${
					this._sBaseUrl
				}/roles/crud?ProcessType=updateOne&${this._getApiParams()}`;

				try {
					const response = await fetch(url, {
						method: "POST",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify(body),
					});

					if (!response.ok) {
						const errorData = await response.json();
						console.error("Error API:", errorData);
						throw new Error(errorData?.error?.message || "Error al editar rol");
					}

					sap.m.MessageToast.show("Rol actualizado correctamente.");

					this.byId("dialogEditarRol").close(); //Cierra el diálogo de EDICIÓN
					this._getAllRoles();
				} catch (err) {
					console.error("Error edit:", err);
					sap.m.MessageBox.error(
						`No se pudo actualizar el rol: ${err.message}`
					);
				}
			},

			// ============================================================
			// CRUD ROLES — ELIMINAR (PASO 1: Muestra confirmación)
			// ============================================================
			onDeleteRolePress: function () {
				const vm = this.getView().getModel("viewModel");
				const role = vm.getProperty("/selectedRole");

				if (!role || !role.ROLEID) {
					return sap.m.MessageToast.show(
						"Por favor, selecciona un rol primero."
					);
				}

				// Muestra el cuadro de diálogo de confirmación
				sap.m.MessageBox.confirm(
					`¿Estás seguro de que deseas eliminar permanentemente el rol "${role.ROLENAME}" con ID ${role.ROLEID}?`,
					{
						icon: sap.m.MessageBox.Icon.WARNING,
						title: "Confirmar Eliminación",
						actions: [
							sap.m.MessageBox.Action.DELETE,
							sap.m.MessageBox.Action.CANCEL,
						],
						emphasizedAction: sap.m.MessageBox.Action.DELETE,
						onClose: function (sAction) {
							// Si el usuario presiona DELETE, ejecutamos la acción de la API
							if (sAction === sap.m.MessageBox.Action.DELETE) {
								this._executeDeleteRole(role.ROLEID);
							}
						}.bind(this), // El .bind(this) es crucial
					}
				);
			},

			// ============================================================
			// CRUD ROLES — ELIMINAR (PASO 2: Ejecuta la API)
			// ============================================================
			_executeDeleteRole: async function (roleId) {
				if (!roleId) {
					sap.m.MessageBox.error("No se encontró el ROLEID para eliminar.");
					return;
				}

				try {
					// El body para eliminar debe ser {"rol": {"ROLEID": "..."}}
					const body = {
						rol: {
							ROLEID: roleId,
						},
					};

					console.log("BODY DELETE:", body);

					const url = `${
						this._sBaseUrl
					}/roles/crud?ProcessType=deleteRol&${this._getApiParams()}`;

					const response = await fetch(url, {
						method: "POST",
						headers: {
							"Content-Type": "application/json",
						},
						body: JSON.stringify(body),
					});

					if (!response.ok) {
						const errorData = await response.json();
						console.error("Error API:", errorData);
						throw new Error(
							errorData?.error?.message || "Error al eliminar rol"
						);
					}

					sap.m.MessageToast.show("Rol eliminado correctamente.");

					// Recargar roles
					this._getAllRoles();
				} catch (err) {
					console.error("Error delete:", err);
					sap.m.MessageBox.error(`No se pudo eliminar el rol: ${err.message}`);
				}
			},

			// ============================================================
			// CERRAR MODALES (Ajustado para ambos diálogos)
			// ============================================================

			onCloseRoleDialog: function () {
				// Cierra el diálogo de Creación si está abierto
				const createDialog = this.byId("roleDialog");
				if (createDialog && createDialog.isOpen()) {
					createDialog.close();
				}
				// Cierra el diálogo de Edición si está abierto
				const editDialog = this.byId("dialogEditarRol");
				if (editDialog && editDialog.isOpen()) {
					editDialog.close();
				}
				//Cierra el diálogo de Info si está abierto
				const infoDialog = this.byId("dialogInfoRol");
				if (infoDialog && infoDialog.isOpen()) {
					infoDialog.close();
				}
				//Cierra el diálogo de Crearapp si está abierto
				const createAppDialog = this.byId("appDialog");
				if (createAppDialog && createAppDialog.isOpen()) {
					createAppDialog.close();
				}
				// Cierra el diálogo de Edición si está abierto
				const editAppDialog = this.byId("dialogEditarApp");
				if (editAppDialog && editAppDialog.isOpen()) {
					editAppDialog.close();
				}
				// onCloseAppDialog
				const infoAppDialog = this.byId("dialogInfoApp");
				if (infoAppDialog && infoAppDialog.isOpen()) {
					infoAppDialog.close();
				}
			},

			//============================================================
			// UTILITY: Construye el body JSON para Crear y Editar Aplicaciones
			//============================================================
			_buildAppBody: function (form, isCreation = false) {
				const body = {
					data: {
						APPID: form.APPID,
						NAME: form.NAME,
						DESCRIPTION: form.DESCRIPTION || "",
					},
				};

				if (isCreation && form.PROCESS) {
					body.data.PROCESS = form.PROCESS;
				}

				return body;
			},

			// =========================================================
			// UTIL: Body para la API de etiquetas (labels)
			// Usamos 'IdAplicaciones' como IDETIQUETA (igual que en React)
			// =========================================================
			_buildLabelCreateBody: function (appId, name) {
				return {
					operations: [
						{
							collection: "values",
							action: "CREATE",
							payload: {
								IDETIQUETA: "IdAplicaciones",
								IDVALOR: appId,
								VALOR: name,
								ALIAS: "",
							},
						},
					],
				};
			},

			//============================================================
			// Método para crear la etiqueta
			//============================================================
			_createLabel: async function (
				labelData,
				dbServer,
				loggedUser = "AGUIZARE"
			) {
				const url = `https://api5papalotescatalogos-caf6azeddbehbbak.mexicocentral-01.azurewebsites.net/api/cat/crudLabelsValues?ProcessType=CRUD&LoggedUser=${loggedUser}&DBServer=${dbServer}`;

				const body = this._buildLabelCreateBody(
					labelData.idvalor,
					labelData.valor
				);

				try {
					const res = await fetch(url, {
						method: "POST",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify(body),
					});

					if (!res.ok) {
						const text = await res.text();
						console.error("Error Labels API:", text);
						throw new Error(text || "Error al crear etiqueta");
					}

					return await res.json();
				} catch (err) {
					console.error("Error en _createLabel:", err);
					throw err;
				}
			},

			//============================================================
			// CRUD APLICACIONES — Abrir diálogo de creación y edicion
			//============================================================
			onOpenCrearApp: function () {
				const vm = this.getView().getModel("viewModel");

				vm.setProperty("/formApp", {
					APPID: "",
					NAME: "",
				});

				this.byId("appDialog").open(); // Abre el diálogo de CREACIÓN
			},

			//=======================================================
			//Método para analizar APPID en tiempo REAL
			//=======================================================
			onAppIdLiveChange: function (oEvent) {
				const value = oEvent.getParameter("value");

				// Solo letras, números y _
				const validRegex = /^[A-Z0-9_]*$/i;

				if (!validRegex.test(value)) {
					sap.m.MessageToast.show("El APPID no permite caracteres especiales");

					// Limpia caracteres inválidos automáticamente
					const clean = value.replace(/[^A-Za-z0-9_]/g, "");

					// Actualizar el modelo
					const vm = this.getView().getModel("viewModel");
					vm.setProperty("/formApp/APPID", clean);
				}
			},

			//============================================================
			// CRUD APLICACIONES — Guardar
			//============================================================
			onCrearApp: async function () {
				const vm = this.getView().getModel("viewModel");
				const form = vm.getProperty("/formApp");

				// Validación básica
				if (!form.NAME) {
					return sap.m.MessageBox.error(
						"El nombre de la aplicación es obligatorio."
					);
				}

				// Si el usuario no escribió APPID → generar uno automáticamente
				if (!form.APPID) {
					form.APPID = this._generateAppId(form.NAME);
				}

				// VALIDACIÓN APPID → Solo letras, números y _
				const validAppIdRegex = /^[A-Z0-9_]+$/i;
				if (!validAppIdRegex.test(form.APPID)) {
					return sap.m.MessageBox.error(
						"El APPID no permite caracteres especiales. Solo letras, números y guión bajo (_)."
					);
				}

				// Construcción del body
				const body = this._buildAppBody(form, true);
				console.log("BODY FINAL ENVIADO (CREAR APP):", body);

				// URL según la API de React
				const url = `${
					this._sBaseUrl
				}/application/crud?ProcessType=createApp&${this._getApiParamsApps()}`;

				try {
					// 1. Crear la aplicación
					const response = await fetch(url, {
						method: "POST",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify(body),
					});

					if (!response.ok) {
						const errorText = await response.text();
						console.error("Error API:", errorText);
						throw new Error(errorText || "Error al crear aplicación");
					}

					const data = await response.json();
					console.log("CREATE APP OK:", data);

					// 2. Crear la etiqueta
					const labelResult = await this._createLabel(
						{
							idetiqueta: "IdAplicaciones",
							idvalor: form.APPID,
							valor: form.NAME,
						},
						this._oAppModel?.getProperty("/databaseType") || "MongoDB",
						"AGUIZARE"
					);

					console.log("CREATE LABEL OK:", labelResult);

					sap.m.MessageToast.show(
						"Aplicación y etiqueta creadas correctamente"
					);
					this.byId("appDialog").close();

					// Refrescar la tabla de aplicaciones
					this._getAllApplications();
				} catch (err) {
					console.error("Error creando aplicación:", err);
					sap.m.MessageBox.error(
						`No se pudo crear la aplicación: ${err.message}`
					);
				}
			},

			// ============================================================
			// CRUD APLICACIONES — Abrir diálogo de edición
			// ============================================================
			onOpenEditarApp: function () {
				const app = this.getView()
					.getModel("viewModel")
					.getProperty("/selectedApp");
				if (!app) return;

				const vm = this.getView().getModel("viewModel");

				// Clonamos la app seleccionada
				vm.setProperty("/formApp", { ...app });

				this.byId("dialogEditarApp").open();
			},

			//=================================================================
			//Helper para actualizar la etiqueta
			_updateLabel: async function (
				label,
				dbServer = "MongoDB",
				loggedUser = "AGUIZARE"
			) {
				const url = `https://api5papalotescatalogos-caf6azeddbehbbak.mexicocentral-01.azurewebsites.net/api/cat/crudLabelsValues?ProcessType=CRUD&LoggedUser=${loggedUser}&DBServer=${dbServer}`;

				const body = {
					operations: [
						{
							collection: "values",
							action: "UPDATE",
							payload: {
								id: label.idvalor,
								updates: {
									VALOR: label.valor,
									ALIAS: label.alias || label.idvalor,
									id: label.idvalor,
								},
							},
						},
					],
				};

				const resp = await fetch(url, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(body),
				});

				if (!resp.ok) {
					const text = await resp.text();
					throw new Error(`Labels API error ${resp.status}: ${text}`);
				}

				return await resp.json();
			},

			// ============================================================
			// CRUD APLICACIONES — Guardar edición
			// ============================================================
			onEditarApp: async function () {
				const vm = this.getView().getModel("viewModel");
				const form = vm.getProperty("/formApp");

				if (!form.APPID) return sap.m.MessageBox.error("APPID es obligatorio.");
				if (!form.NAME)
					return sap.m.MessageBox.error("El nombre es obligatorio.");

				const validAppIdRegex = /^[A-Z0-9_]+$/i;
				if (!validAppIdRegex.test(form.APPID)) {
					return sap.m.MessageBox.error(
						"El APPID solo permite letras, números y _."
					);
				}

				// Reutilizamos el body
				const body = this._buildAppBody(form, false);

				console.log("BODY EDIT:", body);

				const url = `${
					this._sBaseUrl
				}/application/crud?ProcessType=updateApp&${this._getApiParamsApps()}`;

				try {
					const response = await fetch(url, {
						method: "POST",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify({
							appId: form.APPID,
							data: body.data, // <-- SOLO ESTO
						}),
					});

					if (!response.ok) throw new Error(await response.text());

					const data = await response.json();
					console.log("UPDATE OK:", data);

					await this._updateLabel({
						idetiqueta: "IdAplicaciones",
						idvalor: form.APPID,
						valor: form.NAME,
					});

					sap.m.MessageToast.show("Aplicación actualizada correctamente.");

					this.byId("dialogEditarApp").close();
					this._getAllApplications();
				} catch (err) {
					console.error("Error editando aplicación:", err);
					sap.m.MessageBox.error(
						`No se pudo editar la aplicación: ${err.message}`
					);
				}
			},

			// ============================================================
			// CRUD APLICACIONES — Eliminar App (con etiqueta)
			// ============================================================
			onDeleteApp: function () {
				const vm = this.getView().getModel("viewModel");
				const app = vm.getProperty("/selectedApp");

				if (!app) {
					return sap.m.MessageToast.show(
						"Seleccione una aplicación para eliminar."
					);
				}

				const that = this;

				sap.m.MessageBox.confirm(
					`¿Seguro que deseas eliminar la aplicación "${app.NAME}"? Esta acción no se puede deshacer.`,
					{
						title: "Confirmar eliminación",
						actions: ["Eliminar", "Cancelar"],
						emphasizedAction: "Eliminar",

						onClose: async function (action) {
							if (action !== "Eliminar") return;

							try {
								// 1) Eliminar la aplicación
								await that._deleteApplication(app.APPID);

								// 2) Eliminar la etiqueta correspondiente
								await that._deleteLabel({
									idetiqueta: "IdAplicaciones",
									idvalor: app.APPID,
								});

								sap.m.MessageToast.show("Aplicación eliminada correctamente.");
								vm.setProperty("/selectedApp", null);

								// Refrescar tabla
								that._getAllApplications();
							} catch (err) {
								console.error("Error eliminando aplicación:", err);
								sap.m.MessageBox.error(
									`No se pudo eliminar la aplicación: ${err.message}`
								);
							}
						},
					}
				);
			},

			// ============================================================
			// Helper — Eliminar aplicación en backend
			// ============================================================
			_deleteApplication: async function (appId) {
				const url = `${
					this._sBaseUrl
				}/application/crud?ProcessType=deleteHardApp&${this._getApiParamsApps()}`;

				const body = {
					appId: appId,
				};

				const resp = await fetch(url, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(body),
				});

				if (!resp.ok) {
					const text = await resp.text();
					throw new Error(text);
				}

				return await resp.json();
			},

			// ============================================================
			// Helper — Eliminar etiqueta de catálogo
			// ============================================================
			_deleteLabel: async function (
				label,
				dbServer = "MongoDB",
				loggedUser = "AGUIZARE"
			) {
				const url = `https://api5papalotescatalogos-caf6azeddbehbbak.mexicocentral-01.azurewebsites.net/api/cat/crudLabelsValues?ProcessType=CRUD&LoggedUser=${loggedUser}&DBServer=${dbServer}`;

				const body = {
					operations: [
						{
							collection: "values",
							action: "DELETE",
							payload: {
								id: label.idvalor,
								IDVALOR: label.idvalor,
							},
						},
					],
				};

				const resp = await fetch(url, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(body),
				});

				if (!resp.ok) {
					const text = await resp.text();
					throw new Error(`Error eliminando etiqueta: ${text}`);
				}

				return await resp.json();
			},

			//FILTROS!!!
			// ============================================================
			// LÓGICA CENTRAL DE FILTRADO Y ORDENAMIENTO DE APPS
			// ============================================================
			_applyAppFilters: function () {
				const vm = this.getView().getModel("viewModel");
				const oRole = vm.getProperty("/selectedRole");

				// 1. Si no hay rol seleccionado, vaciamos la tabla y salimos
				if (!oRole) {
					this.getView().getModel("filteredApps").setData([]);
					return;
				}

				// 2. Obtener TODAS las apps originales
				const allApps = this.getView().getModel("appsOriginal").getData() || [];

				// 3. Identificar cuáles están asignadas (Array de IDs)
				const assignedIds = (oRole.PROCESS || []).map((p) => p.PROCESSID);

				// 4. Mapear la propiedad 'Asignada' a todas las apps
				let resultApps = allApps.map((app) => {
					return {
						...app,
						Asignada: assignedIds.includes(app.APPID),
					};
				});

				// --- APLICAR FILTRO 1: CATEGORÍA (Select: selCategoria) ---
				// Keys: "ALL" (Todas) | "ADMIN" (Solo Asignadas)
				const sFilterKey = this.byId("selCategoria").getSelectedKey();

				if (sFilterKey === "ADMIN") {
					resultApps = resultApps.filter((app) => app.Asignada === true);
				}

				// --- APLICAR BUSCADOR (SearchField) ---
				// Leemos el valor actual del SearchField (si existe)
				const oSearchField =
					this.byId("filteredAppsSearchField") ||
					this.getView()
						.getControlsByFieldGroupId("")
						.find(
							(c) =>
								c.isA("sap.m.SearchField") &&
								c.getPlaceholder().includes("aplicación")
						);
				// Nota: Asegúrate de ponerle ID al SearchField en la vista para facilitar esto.
				// Si no tienes ID, usa el evento, pero aquí lo haremos generico:

				// *Para simplificar, asumiremos que buscas por el evento o guardas el string de búsqueda en una variable global.
				//  Mejor opción: guardar el valor de búsqueda en viewModel.*
				const sSearchValue = vm.getProperty("/searchAppValue") || ""; // Necesitaremos guardar esto en onSearchApps

				if (sSearchValue) {
					const val = sSearchValue.toLowerCase();
					resultApps = resultApps.filter(
						(app) =>
							(app.APPID || "").toLowerCase().includes(val) ||
							(app.NAME || "").toLowerCase().includes(val)
					);
				}

				// --- APLICAR FILTRO 2: ORDENAMIENTO (Select: selEstado) ---
				// Keys: "ACTIVE" (Por Nombre) | "INACTIVE" (Asignadas Primero)
				const sSortKey = this.byId("selEstado").getSelectedKey();

				if (sSortKey === "ACTIVE") {
					// Ordenar Alfabéticamente (A-Z)
					resultApps.sort((a, b) => (a.NAME || "").localeCompare(b.NAME || ""));
				} else {
					// Ordenar: Primero las Asignadas (true), luego las no asignadas (false)
					// Y secundariamente por nombre para que se vea ordenado dentro de los grupos
					resultApps.sort((a, b) => {
						if (a.Asignada === b.Asignada) {
							return (a.NAME || "").localeCompare(b.NAME || "");
						}
						return b.Asignada - a.Asignada; // true (1) va antes que false (0)
					});
				}

				// 5. Actualizar la tabla final
				this.getView().getModel("filteredApps").setData(resultApps);
			},
			// ============================================================
			// EVENT HANDLERS DE FILTROS
			// ============================================================

			// Cuando cambia el combo de "Filtrar por" (Todas / Asignadas)
			onCategoriaChange: function () {
				this._applyAppFilters();
			},

			// Cuando cambia el combo de "Ordenar por" (Nombre / Asignadas primero)
			onEstadoChange: function () {
				this._applyAppFilters();
			},

			// Cuando escribes en el buscador
			onSearchApps: function (oEvent) {
				const value = oEvent.getParameter("newValue");
				// Guardamos el valor en el viewModel para que _applyAppFilters lo pueda leer
				this.getView()
					.getModel("viewModel")
					.setProperty("/searchAppValue", value);

				this._applyAppFilters();
			},
		});
	}
);
