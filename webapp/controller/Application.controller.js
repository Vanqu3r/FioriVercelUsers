sap.ui.define(
    [
        "./BaseController",
        "sap/m/MessageBox",
        "sap/ui/model/json/JSONModel",
        "sap/ui/model/Filter",
        "sap/ui/model/FilterOperator",
        "sap/ui/core/Fragment",
    ],
    function (
        BaseController,
        MessageBox,
        JSONModel,
        Filter,
        FilterOperator,
        Fragment
    ) {
        "use strict";

        return BaseController.extend("com.my.users.controller.Application", {
            /**
             * - Almacena la instancia del diálogo de "Crear/Editar Vista".
             * Se carga de forma perezosa (lazy loading).
             * @private
             */

            _oViewDialog: null,

            _sBaseUrl: "http://localhost:3333/api",

            _sApiParams: "dbserver=MongoDB&LoggedUser=AGUIZARE",

            onInit: function () {
                // Modelo que contiene toda la data y el estado de la UI del módulo
                // Aquí creamos el 'cerebro'  de nuestra vista. Es un modelo JSON (viewModel)
                // donde guardamos TODO: listas, IDs seleccionados, estados de carga, etc.
                const oViewModel = new JSONModel({
                    applications: [], // Para el combo de 'selecciona tu app'
                    selectedAppId: null, // ID de la aplicación seleccionada

                    masterViews: [], // Lista maestra de TODAS las vistas disponibles
                    masterDataMap: {}, // Un mapa súper útil [appId] -> { datos de esa app }

                    views: [], // La lista que se ve en la primera tabla (la mezcla de maestras + asignadas)
                    processesMap: {}, // Un mapa de [idVista] -> [sus procesos]. ¡Clave para el 'master-detail'!
                    privilegesMap: {}, // Mapa [processId] -> Privilegios asignados (¡Este parece que falta usarlo!)

                    filteredProcesses: [], // Procesos de la vista seleccionada (para tabla 2)
                    filteredPrivileges: [], // Privilegios del proceso seleccionado (para tabla 3)
                    selectedView: null, // Objeto de la vista seleccionada en la tabla
                    selectedProcess: null, // Objeto del proceso seleccionado
                    selectedPrivilege: null, // Objeto del privilegio seleccionado

                    loading: false, // Bandera para mostrar/ocultar el 'busy indicator' principal
                    loadError: null, // Mensaje de error si algo falla al cargar

                    viewFormData: {
                        // El 'borrador' para el formulario del popup (crear/editar vista)
                        isEdit: false,
                        VIEWSID: "",
                        Descripcion: "",
                    },
                    processFormData: {
                        isEdit: false,
                        PROCESSID: "",
                        Descripcion: ""
                    },
                });

                // 'Atachamos' el cerebro a la vista. Ahora la vista puede 'ver' estos datos.
                this.getView().setModel(oViewModel, "viewModel");

                // Al iniciar la vista, cargamos aplicaciones y vistas maestras
                // ¡A por los datos! Llamamos a la función que trae lo esencial para empezar.
                this.loadInitialData();
            },

            /** Carga los datos iniciales de la vista:
             * 1. Lista de aplicaciones.
             * 2. Lista maestra de vistas disponibles.
             * Utiliza Promise.all para ejecutar las llamadas en paralelo y mejorar el tiempo de carga.  
             */
            loadInitialData: async function () {
                const oModel = this.getView().getModel("viewModel");
                // Ponemos el 'spinner' de "cargando..."
                oModel.setProperty("/loading", true);

                try {
                    // Ejecuta ambas consultas al mismo tiempo para mayor velocidad
                    //  Lanzamos TRES peticiones a la vez.
                    // No esperamos a una para lanzar la siguiente. ¡Paralelismo, colega!
                    const [oAppData, aMasterViews, aMasterProcesses] = await Promise.all([
                        this._fetchAppData(), // Trae todas las apps y sus asignaciones (SIN CAMBIOS)
                        this._fetchMasterViews(), // Trae TODAS las vistas que existen (MODIFICADA)
                        this._fetchMasterProcesses(), // Trae TODOS los procesos que existen (MODIFICADA)
                    ]);

                    console.log(aMasterViews);
                    console.log(aMasterProcesses);

                    // Almacena los datos en el modelo
                    // Rellenamos nuestro 'cerebro' (viewModel) con la data fresca.
                    oModel.setProperty("/applications", oAppData.applications);
                    oModel.setProperty("/masterDataMap", oAppData.masterDataMap);
                    oModel.setProperty("/masterViews", aMasterViews);
                    oModel.setProperty("/masterProcesses", aMasterProcesses); // Guardamos la lista maestra de procesos

                } catch (err) {
                    // ¡Ups! Si algo falla, le avisamos al usuario.
                    oModel.setProperty("/loadError", err.message);
                    MessageBox.error("Error al cargar los datos: " + err.message);
                } finally {
                    // Pase lo que pase (bien o mal), quitamos el 'spinner'.
                    oModel.setProperty("/loading", false);
                }
            },

            /**
             *
             *  Manejador de evento para el cambio de selección en el ComboBox de aplicaciones.
             * Reinicia las selecciones y prepara la tabla de vistas (combinando las vistas maestras
             * con las asignadas a la app) para la aplicación seleccionada.
             *
             */
            onAppSelectionChange: function (oEvent) {
                // El usuario cambió la Aplicación en el ComboBox. ¡Manos a la obra!
                const oModel = this.getView().getModel("viewModel");
                // Cachamos el ID de la app que seleccionó.
                const sSelectedAppId = oEvent.getParameter("selectedItem").getKey();
                oModel.setProperty("/selectedAppId", sSelectedAppId);

                // limpiamos la selección en tablas
                this._clearSelections(); // Limpiamos todo lo que estuviera seleccionado abajo.

                try {
                    const oMasterMap = oModel.getProperty("/masterDataMap");
                    const aMasterViews = oModel.getProperty("/masterViews");

                    // Datos de la app seleccionada o valores vacíos si no tiene nada asignado
                    // Buscamos en nuestro 'masterDataMap' los datos de ESA app.
                    // Si no tiene nada (||), creamos un objeto vacío para evitar errores.
                    const oAppData = oMasterMap[sSelectedAppId] || {
                        assignedViews: [],
                        processesMap: {},
                    };

                    // Usamos un Set para rápida búsqueda (O(1)) de vistas asignadas
                    // Creamos un 'Set' (un tipo de lista súper rápida para buscar).
                    // Metemos ahí los IDs de las vistas que SÍ tiene asignadas la app.
                    const aAssignedViewIds = new Set(
                        oAppData.assignedViews.map((v) => v.VIEWSID)
                    );

                    // Construimos la estructura para la tabla de vistas:
                    // Tomamos todas las vistas maestras y marcamos 'isAssigned' si pertenece a la app.
                    // Aquí está el truco: Recorremos TODAS las vistas maestras.
                    const aTableViews = aMasterViews.map((oMasterView) => ({
                        ...oMasterView, // Copiamos los datos de la vista maestra (ID, Descripcion)
                        // Y le añadimos la bandera 'isAssigned' (true/false) usando nuestro 'Set' rápido.
                        isAssigned: aAssignedViewIds.has(oMasterView.VIEWSID),
                        _busy: false, // Indicador 'busy' por fila (para el toggle)
                    }));

                    // ¡Y pa' la tabla!
                    oModel.setProperty("/views", aTableViews);
                    // Guardamos también el mapa de procesos de esta app (lo usaremos al seleccionar una vista).
                    oModel.setProperty("/processesMap", oAppData.processesMap);
                } catch (err) {
                    MessageBox.error("Error al procesar los datos: " + err.message);
                    oModel.setProperty("/views", []);
                }
            },

            /**
             *
             *  Manejador de evento para el CheckBox 'isAssigned' en la tabla de vistas.
             * Llama a las funciones de API para asignar o desasignar la vista de la aplicación.
             * Muestra un indicador 'busy' a nivel de fila durante la operación.
             *
             */
            onAssignViewToggle: async function (oEvent) {
                // ¡Click en el checkbox de la tabla de Vistas! (Asignar/Desasignar)
                const oModel = this.getView().getModel("viewModel");
                const bSelected = oEvent.getParameter("selected"); // ¿Está marcado (true) o desmarcado (false)?
                const oContext = oEvent.getSource().getBindingContext("viewModel");
                const oView = oContext.getObject(); // Obtenemos los datos de la fila (la vista)
                const sAppId = oModel.getProperty("/selectedAppId");

                if (!sAppId) return; // No debería pasar, pero por si acaso.

                // Indicamos que esa fila está "ocupada" mientras se realiza la operación
                // Ponemos esa fila específica en 'modo ocupado'. Mola, ¿eh?
                oModel.setProperty(oContext.getPath() + "/_busy", true);

                try {
                    if (bSelected) {
                        // Si lo marcó (ASIGNAR):
                        // Asignar: Llama a la API de asignación
                        await this._assignViewToApp(sAppId, oView.VIEWSID);
                        MessageBox.success(`Vista "${oView.Descripcion}" asignada.`);

                        // Al asignar la vista, consultamos sus procesos (o usamos los ya cacheados si existen)
                        // TODO: Aquí podríamos precargar los procesos de esta vista si no los tenemos.
                        // (Aunque la lógica de _fetchAppData ya los trae... así que quizás estamos bien)

                    } else {
                        // Si lo desmarcó (DESASIGNAR):
                        // Desasignar: Llama a la API de desasignación
                        await this._unassignViewFromApp(sAppId, oView.VIEWSID);
                        MessageBox.warning(`Vista "${oView.Descripcion}" desasignada.`);

                        // Al desasignar, limpiamos procesos asociados de la caché y de la pantalla
                        oModel.setProperty(`/processesMap/${oView.VIEWSID}`, []); // Limpiamos el mapa
                        // Si justo era la vista que estaba seleccionada, limpiamos las tablas de abajo.
                        if (oModel.getProperty("/selectedView")?.VIEWSID === oView.VIEWSID) {
                            this._clearProcessAndPrivilegeSelection();
                        }
                    }
                } catch (err) {
                    MessageBox.error("Error al actualizar la asignación: " + err.message);

                    // Si falló, revertimos el estado visual del checkbox a su estado anterior
                    // ¡MUY IMPORTANTE! Si intentó marcar y falló, lo volvemos a desmarcar.
                    oModel.setProperty(oContext.getPath() + "/isAssigned", !bSelected);
                } finally {
                    // Quitamos el indicador 'busy' de la fila
                    oModel.setProperty(oContext.getPath() + "/_busy", false);
                }
            },

            /**
             *
             *  Manejador de evento para la selección de fila en la tabla de Vistas (sap.ui.table).
             *
             */
            onViewSelectionChange: function (oEvent) {
                // El usuario hizo click en una fila de la tabla de Vistas.
                const oModel = this.getView().getModel("viewModel");
                const oContext = oEvent.getParameter("rowContext");

                // Limpia las tablas de procesos y privilegios
                this._clearProcessAndPrivilegeSelection();

                if (!oContext) {
                    // Si deseleccionó (click en el header, etc.), limpiamos y nos vamos.
                    oModel.setProperty("/selectedView", null);
                    return;
                }

                // Pillamos la vista que seleccionó.
                const oSelectedView = oContext.getObject();
                oModel.setProperty("/selectedView", oSelectedView);

                // Si la vista seleccionada no está asignada, no mostramos nada.

                if (!oSelectedView.isAssigned) {
                    // ...le damos un toque (MessageBox) y no mostramos nada.
                    MessageBox.information(
                        "Esta vista aún no está asignada. Activa la casilla para gestionarla."
                    );
                    this.byId("viewsTable").clearSelection(); // Quitamos la selección visual
                    oModel.setProperty("/selectedView", null); // Quitamos la selección lógica
                    return;
                }

                // ¡Aquí viene lo bueno! Mostramos TODOS los procesos, marcando los asignados.

                // 1. Obtener la lista maestra de TODOS los procesos (ya la tenemos en el modelo)
                const aMasterProcesses = oModel.getProperty("/masterProcesses");

                // 2. Obtener los procesos YA ASIGNADOS a esta vista
                // (El /processesMap se pobló durante onAppSelectionChange)
                const oProcessesMap = oModel.getProperty("/processesMap");
                const aAssignedProcesses = oProcessesMap[oSelectedView.VIEWSID] || [];

                // 3. Crear un Set de IDs asignados para búsqueda rápida (O(1))
                const aAssignedProcessIds = new Set(
                    aAssignedProcesses.map((p) => p.PROCESSID)
                );

                // 4. Mapear la lista maestra y marcar 'isAssigned'
                // (Igual que hicimos con las vistas)
                const aTableProcesses = aMasterProcesses.map((oMasterProcess) => ({
                    ...oMasterProcess, // Datos maestros (ID, Descripcion)
                    isAssigned: aAssignedProcessIds.has(oMasterProcess.PROCESSID), // ¿Está asignado? (true/false)
                    _busy: false, // Indicador 'busy' por fila (para el toggle)
                }));

                // 5. Asignar a 'filteredProcesses' (la propiedad correcta del viewModel)
                oModel.setProperty("/filteredProcesses", aTableProcesses);

                // --- FIN DE LA NUEVA LÓGICA ---
            },

            /**
             *  
             *  Manejador de evento para la selección de fila en la tabla de Procesos.
             * Muestra los privilegios asociados al proceso seleccionado en la tabla de Privilegios.
             *
             */
            onProcessSelectionChange: function (oEvent) {
                // El usuario hizo click en una fila de la tabla de Procesos.
                // ¡Vamos a por el último nivel: los Privilegios!
                const oModel = this.getView().getModel("viewModel");
                const oContext = oEvent.getParameter("rowContext");

                // Limpia la tabla de privilegios
                oModel.setProperty("/filteredPrivileges", []);
                oModel.setProperty("/selectedPrivilege", null);
                this.byId("privilegesTable").clearSelection();

                if (!oContext) {
                    // Si deselecciona, limpiamos y adiós.
                    oModel.setProperty("/selectedProcess", null);
                    return;
                }

                // Pillamos el proceso seleccionado.
                const oSelectedProcess = oContext.getObject();
                oModel.setProperty("/selectedProcess", oSelectedProcess);

                oModel.setProperty(
                    "/filteredPrivileges",
                    oModel.getProperty("/privilegesMap")[oSelectedProcess.PROCESSID] || []
                );
            },

            /**
             *
             *  Manejador de evento para la selección de fila en la tabla de Privilegios.
             * Almacena el privilegio seleccionado en el modelo.
             *
             */
            onPrivilegeSelectionChange: function (oEvent) {
                // Click en la tabla de privilegios. Ya no hay más niveles.
                // Solo guardamos el privilegio seleccionado por si quiere borrarlo.
                const oContext = oEvent.getParameter("rowContext");
                this.getView()
                    .getModel("viewModel")
                    .setProperty(
                        "/selectedPrivilege",
                        oContext ? oContext.getObject() : null
                    );
            },

            /**
             *
             *  Filtra la tabla de Vistas (sap.ui.table.Table) basado en el texto
             * ingresado por el usuario. Busca por VIEWSID o Descripcion.
             *
             */
            onSearchViews: function (oEvent) {
                // ¡A buscar! 🕵️ El usuario escribió en el SearchField de Vistas.
                const sQuery = oEvent.getParameter("query").toLowerCase(); // Pillamos lo que escribió (en minúsculas)
                const aFilters = [];

                if (sQuery) {
                    // Crea un filtro OR para buscar en ambas columnas
                    // Le decimos: "busca en VIEWSID O (and: false) en Descripcion"
                    aFilters.push(
                        new Filter({
                            filters: [
                                new Filter("VIEWSID", FilterOperator.Contains, sQuery),
                                new Filter("Descripcion", FilterOperator.Contains, sQuery),
                            ],
                            and: false, // Operador OR
                        })
                    );
                }

                // Aplica el filtro al binding de las filas de la tabla
                // ¡Filtramos la tabla!
                this.byId("viewsTable").getBinding("rows").filter(aFilters);
            },

            /**
             *
             * Almacena la instancia en 'this._oViewDialog' para reutilizarla en futuras llamadas.
             *
             */
            _getDialog: function () {
                if (!this._oViewDialog) {
                    this._oViewDialog = this.loadFragment({
                        id: this.getView().getId(),
                        name: "com.my.users.fragment.ViewDialog", // Nombre del fragmento
                        controller: this,
                    }).then((oDialog) => {
                        this.getView().addDependent(oDialog);
                        return oDialog;
                    });
                }
                return this._oViewDialog;
            },

            /**
             *
             *  Abre el diálogo para crear una nueva vista (maestra).
             * Resetea el formulario 'viewFormData' a valores por defecto.
             */
            onCreateView: function () {
                // ... (Lógica para leer appModel si la necesitas) ...

                // Limpiamos el 'borrador' (viewFormData)
                this.getView().getModel("viewModel").setProperty("/viewFormData", {
                    isEdit: false,
                    VIEWSID: "",
                    Descripcion: "",
                });

                // Obtiene y abre el diálogo
                this._getDialog().then((oDialog) => {
                    oDialog.setTitle("Crear Nueva Vista");
                    oDialog.open();
                });
            },

            /**
             *
             *  Abre el diálogo para editar la vista seleccionada en la tabla.
             *
             */
            onEditView: function () {
                const oSelectedView = this.getView()
                    .getModel("viewModel")
                    .getProperty("/selectedView");

                if (!oSelectedView) {
                    MessageBox.warning("Selecciona una vista para editar.");
                    return;
                }

                this.getView()
                    .getModel("viewModel")
                    .setProperty("/viewFormData", {
                        isEdit: true,
                        ...oSelectedView,
                    });

                this._getDialog().then((oDialog) => {
                    oDialog.setTitle("Editar Vista");
                    oDialog.open();
                });
            },

            /**
             * @function onCloseDialog
             * @description Cierra el diálogo de creación/edición de vistas.
             */
            onCloseDialog: function () {
                this._getDialog().then((oDialog) => oDialog.close());
            },
            /**
             *
             * Determina si es una creación o edición y llama a la API correspondiente
             *
             */
            onSaveView: async function () {
                const oModel = this.getView().getModel("viewModel");
                const oFormData = oModel.getProperty("/viewFormData");

                try {
                    if (oFormData.isEdit) {
                        // TODO: Implementar _updateMasterView si es necesario
                        // (Usando la API de CRUD con action: 'UPDATE')
                        MessageBox.success("Vista actualizada. (Demo)");
                    } else {
                        // Si es nuevo, llamamos a la API de crear (MODIFICADA)
                        await this._createMasterView(oFormData);
                        MessageBox.success("Vista creada.");
                    }

                    this.onCloseDialog();

                    // Refrescamos la lista maestra de vistas
                    const aMasterViews = await this._fetchMasterViews();
                    oModel.setProperty("/masterViews", aMasterViews);

                    // TRUCAZO: Forzamos el refresco de la tabla de vistas
                    if (oModel.getProperty("/selectedAppId")) {
                        this.byId("appSelector").fireEvent("change", {
                            selectedItem: this.byId("appSelector").getSelectedItem(),
                        });
                    }
                } catch (err) {
                    MessageBox.error(err.message || "Error al guardar.");
                }
            },
            _getProcessDialog: function () {
                if (!this._oProcessDialog) {
                    this._oProcessDialog = this.loadFragment({
                        id: this.getView().getId(),
                        // ¡OJO! Este fragmento debes crearlo tú.
                        name: "com.my.users.fragment.ProcessDialog",
                        controller: this,
                    }).then((oDialog) => {
                        this.getView().addDependent(oDialog);
                        return oDialog;
                    });
                }
                return this._oProcessDialog;
            },

            /**
             * Abre el diálogo para crear un nuevo Proceso.
             */
            onCreateProcess: function () {
                // Ya no es un placeholder
                // Limpiamos el 'borrador' (processFormData)
                this.getView().getModel("viewModel").setProperty("/processFormData", {
                    isEdit: false,
                    PROCESSID: "",
                    Descripcion: "",
                });

                // Obtiene y abre el diálogo de Proceso
                this._getProcessDialog().then((oDialog) => {
                    oDialog.setTitle("Crear Nuevo Proceso");
                    oDialog.open();
                });
            },

            /**
            * Abre el diálogo para editar el Proceso seleccionado.
            */
            onEditProcess: function () {
                const oSelectedProcess = this.getView()
                    .getModel("viewModel")
                    .getProperty("/selectedProcess");

                if (!oSelectedProcess) {
                    MessageBox.warning("Selecciona un proceso para editar.");
                    return;
                }

                // Carga los datos del proceso en el formulario
                this.getView()
                    .getModel("viewModel")
                    .setProperty("/processFormData", {
                        isEdit: true,
                        ...oSelectedProcess,
                    });

                this._getProcessDialog().then((oDialog) => {
                    oDialog.setTitle("Editar Proceso");
                    oDialog.open();
                });
            },
            /**
             * Cierra el diálogo de Proceso.
             */
            onCloseProcessDialog: function () {
                this._getProcessDialog().then((oDialog) => oDialog.close());
            },

            /**
             * Guarda el Proceso (Nuevo o Edición).
             */
            onSaveProcess: async function () {
                const oModel = this.getView().getModel("viewModel");
                const oFormData = oModel.getProperty("/processFormData"); // Usa processFormData

                try {
                    if (oFormData.isEdit) {
                        // TODO: Implementar _updateMasterProcess
                        MessageBox.success("Proceso actualizado. (Demo)");
                    } else {
                        // Llama a la nueva función para crear el proceso
                        await this._createMasterProcess(oFormData);
                        MessageBox.success("Proceso creado.");
                    }

                    this.onCloseProcessDialog(); // Cierra el diálogo de proceso

                    // Refrescamos la lista maestra de procesos
                    const aMasterProcesses = await this._fetchMasterProcesses();
                    oModel.setProperty("/masterProcesses", aMasterProcesses);

                    // TRUCAZO 2: Forzamos el refresco de la TABLA de procesos
                    const oViewsTable = this.byId("viewsTable");
                    const iSelectedIndex = oViewsTable.getSelectedIndex();

                    if (iSelectedIndex !== -1) { // Asegurarse de que hay algo seleccionado
                        const oSelectedViewContext = oViewsTable.getContextByIndex(iSelectedIndex);
                        // Dispara el evento que recarga la tabla de procesos
                        this.onViewSelectionChange({
                            getParameter: (sParam) => sParam === "rowContext" ? oSelectedViewContext : null
                        });
                    }

                } catch (err) {
                    MessageBox.error(err.message || "Error al guardar el proceso.");
                }
            },

            /**
             *
             *  Llama a la API para crear una nueva vista en el maestro de vistas.
             *
             */
            _createMasterView: async function (oViewData) {


                const sApiRoute = "https://api4papalotescatalogos-bmgjbvgjdhf6eafj.mexicocentral-01.azurewebsites.net/api/cat/crudLabelsValues?ProcessType=CRUD&LoggedUser=MIGUELLOPEZ&DBServer=MongoDB";


                // Montamos el 'payload' (el JSON) que espera la API de CRUD
                const oBody = {
                    operations: [
                        {
                            collection: 'values',
                            action: 'CREATE',
                            payload: {
                                IDETIQUETA: "IdVistas",
                                IDVALOR: oViewData.VIEWSID,
                                VALOR: oViewData.VIEWSID,
                                ALIAS: oViewData.VIEWSID,
                                DESCRIPCION: oViewData.Descripcion,
                            }
                        }
                    ]

                };
                console.log("Creating master view with body:", oBody);
                const res = await fetch(sApiRoute, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(oBody),
                });

                if (!res.ok) {
                    let msg = `Error HTTP ${res.status}`;
                    try {
                        msg = (await res.json()).messageUSR || msg;
                    } catch (e) {
                        msg = await res.text(); // Fallback si el JSON falla
                    }
                    throw new Error(msg);
                }

                const data = await res.json();
                // Asumimos que la respuesta de tu API de CRUD también tiene un 'success'
                if (data.success === false) { // Chequeo explícito por si 'success' no es 'true'
                    throw new Error(data.messageUSR || "La API de CRUD reportó un error");
                }

                return data;
            },

            // <<< FUNCIÓN NUEVA >>>
            /**
             * Llama a la API de CRUD para crear un nuevo proceso maestro.
             * (Usa la lógica de 'createLabel')
             */
            _createMasterProcess: async function (oProcessData) {
                // Apunta a la API de CRUD (localhost:3034)
                const sApiRoute = `https://api4papalotescatalogos-bmgjbvgjdhf6eafj.mexicocentral-01.azurewebsites.net/api/cat/crudLabelsValues?ProcessType=CRUD&LoggedUser=MIGUELLOPEZ&DBServer=MongoDB`;

                const oBody = {

                    operations: [
                        {
                            collection: 'values',
                            action: 'CREATE',
                            payload: {
                                IDETIQUETA: "IdProcesos",
                                IDVALOR: oProcessData.PROCESSID,
                                VALOR: oProcessData.PROCESSID,
                                ALIAS: oProcessData.PROCESSID,
                                DESCRIPCION: oProcessData.Descripcion,
                            }
                        }
                    ]
                };
                console.log("Creating master process with body:", oBody);
                const res = await fetch(sApiRoute, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(oBody),
                });

                if (!res.ok) {
                    let msg = `Error HTTP ${res.status}`;
                    try {
                        msg = (await res.json()).messageUSR || msg;
                    } catch (e) {
                        msg = await res.text();
                    }
                    throw new Error(msg);
                }

                const data = await res.json();
                if (data.success === false) {
                    throw new Error(data.messageUSR || "La API de CRUD reportó un error");
                }

                return data;
            },

            /**
             *
             *  Muestra un diálogo de confirmación para eliminar la vista (maestra) seleccionada.
             *
             */
            onDeleteView: function () {
                // Click en el botón de 'Borrar Vista' (el del icono de basura 🗑️).
                const oModel = this.getView().getModel("viewModel");
                const oSelectedView = oModel.getProperty("/selectedView");
                if (!oSelectedView) return; // Si no hay nada seleccionado, no hacemos nada.

                // Mostramos el popup de confirmación. ¡Peligro!
                MessageBox.confirm(
                    `¿Eliminar la vista "${oSelectedView.Descripcion}"?`, {
                    title: "Confirmación",
                    // El .bind(this) es vital para que dentro del 'onClose' podamos usar 'this' (el controlador).
                    onClose: function (sAction) {
                        if (sAction === MessageBox.Action.OK) {
                            // ¡PENDIENTE! Aquí iría la llamada 'fetch' para borrar de verdad.
                            // TODO: Implementar llamada a API para _deleteMasterView
                            console.log("Vista eliminada:", oSelectedView.VIEWSID);
                            // Y después de borrar, refrescar la lista (this._fetchMasterViews y fireEvent)
                        }
                    }.bind(this),
                }
                );
            },

            /**
             *
             *  Muestra un diálogo de confirmación para eliminar el proceso seleccionado.
             *
             */
            onDeleteProcess: function () {
                // Click en 'Borrar Proceso'.
                const oSelectedProcess =
                    this.getView().getModel("viewModel").getProperty("/selectedProcess");
                if (!oSelectedProcess) return;

                MessageBox.confirm(
                    `¿Eliminar el proceso "${oSelectedProcess.Descripcion}"?`, {
                    title: "Confirmación",
                    onClose: (sAction) => {
                        if (sAction === MessageBox.Action.OK) {
                            // TODO: Implementar llamada a API para borrar proceso
                            console.log("Proceso eliminado:", oSelectedProcess.PROCESSID);
                        }
                    },
                    // (Aquí no hace falta .bind(this) porque usamos una 'arrow function' (=>)
                    // que hereda el 'this' automáticamente. ¡Moderno!)
                }
                );
            },

            /**
             *
             *  Muestra un diálogo de confirmación para eliminar el privilegio seleccionado.
             *
             */
            onDeletePrivilege: function () {
                // Click en 'Borrar Privilegio'.
                const oSelectedPrivilege =
                    this.getView().getModel("viewModel").getProperty("/selectedPrivilege");
                if (!oSelectedPrivilege) return;

                MessageBox.confirm(
                    `¿Eliminar el privilegio "${oSelectedPrivilege.Descripcion}"?`, {
                    title: "Confirmación",
                    onClose: (sAction) => {
                        if (sAction === MessageBox.Action.OK) {
                            // TODO: Implementar llamada a API para borrar privilegio
                            console.log(
                                "Privilegio eliminado:",
                                oSelectedPrivilege.PRIVILEGIEID
                            );
                        }
                    },
                }
                );
            },

            /**
             *
             *  Placeholder para la funcionalidad de crear un proceso.
             */


            /*
             *          Placeholder para la funcionalidad de crear un privilegio. */
            onCreatePrivilege: function () {
                // Botón 'Crear' de Privilegios.
                MessageBox.information("Función para crear privilegio.");
                // (Igual, aquí iría un Dialog para Privilegios)
            },

            /** Resetea la selección de la aplicación y las tablas de vistas*/
            _clearSelections: function () {
                // Función 'limpiadora' general. 🧹
                // Resetea TODO cuando cambiamos de Aplicación.
                const oModel = this.getView().getModel("viewModel");
                oModel.setProperty("/views", []); // Limpia tabla vistas
                oModel.setProperty("/selectedView", null);
                this._clearProcessAndPrivilegeSelection(); // Llama a la otra limpiadora
            },

            /** Resetea la selección y datos de las tablas de procesos y privilegios.*/

            _clearProcessAndPrivilegeSelection: function () {
                // Función 'limpiadora' de segundo nivel.
                // Resetea solo las tablas de procesos y privilegios.
                const oModel = this.getView().getModel("viewModel");
                oModel.setProperty("/selectedProcess", null);
                oModel.setProperty("/selectedPrivilege", null);
                oModel.setProperty("/filteredProcesses", []); // Limpia tabla procesos
                oModel.setProperty("/filteredPrivileges", []); // Limpia tabla privilegios
                this.byId("processesTable").clearSelection();
                this.byId("privilegesTable").clearSelection();
            },

            // --- SECCIÓN DE LLAMADAS A API ---

            _fetchAppData: async function () {
                // Trae TODA la data de TODAS las apps. (La llamada 'gorda' del onInit).
                const sApiRoute = `${this._sBaseUrl}/application/crud?ProcessType=getAplications&${this._sApiParams}`;

                const res = await fetch(sApiRoute, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({}),
                });

                if (!res.ok) throw new Error(`Error HTTP ${res.status} al cargar aplicaciones`);

                const data = await res.json();
                if (!data.success || !data.data[0].dataRes) {
                    throw new Error(data.messageUSR || "No se pudieron cargar las aplicaciones");
                }

                // La respuesta de la API es un poco... anidada. Buceamos hasta los datos.
                const aAllAppsData = data.data[0].dataRes;

                // Preparamos las estructuras que necesita el viewModel.
                const aApplications = []; // Lista limpia para el ComboBox
                const oMasterMap = {}; // Mapa [appId] -> { datos de asignación }

                // Recorremos todas las apps para construir las estructuras de datos para la UI
                aAllAppsData.forEach((app) => {
                    // 1. Lista simple de aplicaciones (para el ComboBox)
                    aApplications.push({
                        APPID: app.APPID,
                        NAME: app.NAME,
                    });

                    // 2. Estructuras internas para el mapa
                    const aAssignedViews = [];
                    const oProcessesMap = {}; // Mapa [viewId] -> [procesos]

                    // Recorremos las VISTAS de esta app.
                    // El (app.VIEWS || []) es un truco 'defensivo'. Si 'VIEWS' es null, usa un array vacío y no peta.
                    (app.VIEWS || []).forEach((view) => {
                        aAssignedViews.push({ VIEWSID: view.VIEWSID });

                        const aProcesses = [];
                        // 3. Recorremos los PROCESOS de esta vista.
                        (view.PROCESS || []).forEach((proc) => {
                            aProcesses.push({
                                PROCESSID: proc.PROCESSID,
                                Descripcion: proc.PROCESSID, // (Falta descripción en API?)
                                // TODO: Si la API de 'getAplications' no trae la DESCRIPCION del proceso,
                                // esta 'Descripcion' estará mal (será el ID).
                                // Habría que cruzarla con la lista de 'masterProcesses'
                            });
                        });
                        // Mapa [viewId] -> [procesos]
                        oProcessesMap[view.VIEWSID] = aProcesses;
                    });

                    // 4. Guardamos todo en nuestro súper mapa.
                    // Queda así: masterMap['APP_01'] = { assignedViews: [...], processesMap: {...} }
                    oMasterMap[app.APPID] = {
                        assignedViews: aAssignedViews,
                        processesMap: oProcessesMap,
                    };
                });

                // Devolvemos el paquete de datos listo.
                return { applications: aApplications, masterDataMap: oMasterMap };
            },

            // <<< INICIO DE CAMBIOS >>>
            // <<< INICIO DE CAMBIOS >>>

            // Función modificada para usar la API de catálogos de Azure
            _fetchMasterViews: async function () {
                // Trae la lista COMPLETA de vistas maestras desde la nueva API de catálogos.
                const sApiRoute = "https://api4papalotescatalogos-bmgjbvgjdhf6eafj.mexicocentral-01.azurewebsites.net/api/cat/crudLabelsValues?ProcessType=GetAll&LoggedUser=MIGUELLOPEZ&DBServer=MongoDB&IDETIQUETA=IdVistas";

                // Esta API usa GET, no POST
                const res = await fetch(sApiRoute, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({}),
                });

                if (!res.ok) throw new Error(`Error HTTP ${res.status} al cargar las vistas maestras (Catálogo)`);

                const data = await res.json();

                if (!data.success) {
                    throw new Error(data.messageUSR || "La API de catálogos (vistas) no tuvo éxito");
                }

                // Navegamos de forma segura hasta el array 'valores'
                
                
                const aValores = data.data[0]?.dataRes;
                if (!aValores) {
                    console.warn("No se encontró el array 'valores' en la API de catálogos (vistas), devolviendo vacío.");
                    return []; // Devolvemos vacío para evitar errores
                };
               
                const oProcesosData = aValores.find(
                    (item) => item.IDETIQUETA === "IdVistas"
                );
               
                
                console.log(oProcesosData)
                // 2. Mapeamos usando IDVALOR
                return oProcesosData.valores.map((view) => ({
                    VIEWSID: view.ALIAS, 
                    Descripcion: view.DESCRIPCION,
                }));
            },

            // Función modificada para usar la API de catálogos de Azure
            _fetchMasterProcesses: async function () {
                const sApiRoute = "https://api4papalotescatalogos-bmgjbvgjdhf6eafj.mexicocentral-01.azurewebsites.net/api/cat/crudLabelsValues?ProcessType=GetAll&LoggedUser=MIGUELLOPEZ&DBServer=MongoDB&IDETIQUETA=IdProcesos";

                const res = await fetch(sApiRoute, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({}),
                });
                if (!res.ok) throw new Error(`Error HTTP ${res.status} al cargar los procesos maestros (Catálogo)`);

                const data = await res.json();
                if (!data.success) {
                    throw new Error(data.messageUSR || "La API de catálogos (procesos) no tuvo éxito");
                }

                // Navegamos de forma segura hasta el array dataRes
                const aDataRes = data.data[0]?.dataRes;
                if (!aDataRes || aDataRes.length === 0) {
                    console.warn("No se encontró el array 'dataRes' en la API de catálogos (procesos), devolviendo vacío.");
                    return [];
                }

                // 1. BUSCAMOS el objeto que SÍ tiene los procesos
                const oProcesosData = aDataRes.find(
                    (item) => item.IDETIQUETA === "IdProcesos"
                );

                // 2. Verificamos si lo encontramos y si tiene 'valores'
                if (!oProcesosData || !oProcesosData.valores) {
                    console.warn("No se encontró el objeto 'IdProcesos' o su array 'valores' en dataRes, devolviendo vacío.");
                    return [];
                }


                return oProcesosData.valores.map((process) => ({
                    PROCESSID: process.IDVALOR,
                    Descripcion: process.DESCRIPCION,
                }));
            },
            // <<< FIN DE CAMBIOS >>>


            _assignViewToApp: async function (sAppId, sViewId) {
                // API para ASIGNAR VISTA (checkbox 'on')
                const sApiRoute = `${this._sBaseUrl}/application/crud?ProcessType=addView&${this._sApiParams}`;

                const oBody = {
                    appId: sAppId,
                    // ¡Qué curioso! La API parece esperar el texto "String" aquí.
                    // (Si esto falla, revisa si realmente espera sViewId o sProcessId).
                    viewId: "String",
                    processId: "String",
                    data: {
                        // Aquí sí pasamos el ID de la vista que queremos asignar.
                        VIEWSID: sViewId,
                    },
                };

                const res = await fetch(sApiRoute, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(oBody),
                });

                // Control de errores (simplificado)
                if (!res.ok) {
                    let msg = `Error HTTP ${res.status}`;
                    try {
                        msg = (await res.json()).messageUSR || msg;
                    } catch (e) {
                        /* Silencioso */
                    }
                    throw new Error(msg);
                }

                const data = await res.json();
                if (!data.success) throw new Error(data.messageUSR);
                return data;
            },

            _unassignViewFromApp: async function (sAppId, sViewId) {
                // API para DESASIGNAR VISTA (checkbox 'off')
                const sApiRoute = `${this._sBaseUrl}/application/crud?ProcessType=deleteHardView&${this._sApiParams}`;

                const oBody = {
                    appId: sAppId,
                    viewId: sViewId, // Aquí sí parece esperar el ID
                    processId: "String", // Y aqu
                };

                const res = await fetch(sApiRoute, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(oBody),
                });

                // Control de errores (simplificado)
                if (!res.ok) {
                    let msg = `Error HTTP ${res.status}`;
                    try {
                        msg = (await res.json()).messageUSR || msg;
                    } catch (e) {
                        /* Silencioso */
                    }
                    throw new Error(msg);
                }

                const data = await res.json();
                if (!data.success) throw new Error(data.messageUSR);
                return data;
            },

            onAssignProcessToggle: async function (oEvent) {
                // ¡Click en el checkbox de la tabla de PROCESOS! (Asignar/Desasignar)
                const oModel = this.getView().getModel("viewModel");
                const bSelected = oEvent.getParameter("selected"); // ¿Marcado (true) o desmarcado (false)?
                const oContext = oEvent.getSource().getBindingContext("viewModel");
                const oProcess = oContext.getObject(); // Los datos de la fila del proceso

                // Necesitamos saber la App y la Vista seleccionadas (los "padres")
                const sAppId = oModel.getProperty("/selectedAppId");
                const oSelectedView = oModel.getProperty("/selectedView");

                if (!sAppId || !oSelectedView) return; // Seguridad

                const sViewId = oSelectedView.VIEWSID;

                // Ponemos la fila del proceso en 'modo ocupado'.
                oModel.setProperty(oContext.getPath() + "/_busy", true);

                try {
                    if (bSelected) {
                        // (ASIGNAR)
                        // Asignar: Llama a la API de asignación
                        await this._assignProcessToView(sAppId, sViewId, oProcess.PROCESSID);
                        MessageBox.success(`Proceso "${oProcess.Descripcion}" asignado.`);

                        // Actualizamos el 'processesMap' local para mantener consistencia
                        // Actualizamos nuestro 'cerebro' (el processesMap) A MANO.
                        const oProcessesMap = oModel.getProperty("/processesMap");
                        const aCurrentProcesses = oProcessesMap[sViewId] || [];
                        // Añadimos el nuevo proceso a la lista de esa vista.
                        // (Así nos ahorramos un 'fetch' para recargar todo).
                        aCurrentProcesses.push({ PROCESSID: oProcess.PROCESSID, Descripcion: oProcess.Descripcion });
                        oModel.setProperty(`/processesMap/${sViewId}`, aCurrentProcesses);

                        // TODO: Aquí deberías cargar los privilegios de este proceso
                        // ¡PENDIENTE! Cuando asignamos un proceso, deberíamos cargar
                        // los privilegios que pueda tener asociados.
                        // const aPrivileges = await this._fetchPrivilegesForProcess(oProcess.PROCESSID);
                        // oModel.setProperty(`/privilegesMap/${oProcess.PROCESSID}`, aPrivileges);

                    } else {
                        // (DESASIGNAR)
                        // Desasignar: Llama a la API de desasignación
                        // ¡ERROR! Esta función no está definida abajo. Habría que crearla.
                        await this._unassignProcessFromView(sAppId, sViewId, oProcess.PROCESSID);
                        MessageBox.warning(`Proceso "${oProcess.Descripcion}" desasignado.`);

                        // Actualizamos el 'processesMap' local
                        const oProcessesMap = oModel.getProperty("/processesMap");
                        let aCurrentProcesses = oProcessesMap[sViewId] || [];
                        // Actualizamos el 'processesMap' a mano, pero esta vez... ¡filtrando!
                        // Creamos una nueva lista que excluye el proceso que acabamos de quitar.
                        aCurrentProcesses = aCurrentProcesses.filter(p => p.PROCESSID !== oProcess.PROCESSID);
                        oModel.setProperty(`/processesMap/${sViewId}`, aCurrentProcesses);

                        // Al desasignar, limpiamos privilegios asociados
                        oModel.setProperty(`/privilegesMap/${oProcess.PROCESSID}`, []); // Limpiamos el mapa (si existía)
                        // Si justo era el proceso seleccionado, limpiamos la tabla de privilegios.
                        if (oModel.getProperty("/selectedProcess")?.PROCESSID === oProcess.PROCESSID) {
                            // ¡Ups! Esta función no existe (aún).
                            // La idea es buena: si deseleccionas el proceso, quita la selección
                            // de la tabla de privilegios.

                            // CORRECCIÓN: La función que necesitas es _clearProcessAndPrivilegeSelection
                            // o una más específica. Voy a crearla.
                            this._clearPrivilegeSelection(); // Llamo a una nueva función auxiliar

                        }
                    }
                } catch (err) {
                    MessageBox.error("Error al actualizar la asignación: " + err.message);
                    // Revertimos el estado visual del checkbox
                    oModel.setProperty(oContext.getPath() + "/isAssigned", !bSelected);
                } finally {
                    // Quitamos el indicador 'busy' de la fila
                    oModel.setProperty(oContext.getPath() + "/_busy", false);
                }
            },

            // Función auxiliar que faltaba en tu lógica original (onAssignProcessToggle)
            _clearPrivilegeSelection: function () {
                const oModel = this.getView().getModel("viewModel");
                oModel.setProperty("/selectedPrivilege", null);
                oModel.setProperty("/filteredPrivileges", []); // Limpia tabla privilegios
                this.byId("privilegesTable").clearSelection();
            },


            _assignProcessToView: async function (sAppId, sViewId, sProcessId) {

                const sApiRoute = `${this._sBaseUrl}/application/crud?ProcessType=addProcess&${this._sApiParams}`;

                const oBody = {
                    appId: sAppId,
                    viewId: sViewId, // Aquí sí pasamos el ID de la vista
                    processId: sProcessId

                };

                const res = await fetch(sApiRoute, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(oBody),
                });

                if (!res.ok) {
                    let msg = `Error HTTP ${res.status}`;
                    try { msg = (await res.json()).messageUSR || msg; } catch (e) { /* Silencioso */ }
                    throw new Error(msg);
                }

                const data = await res.json();
                if (!data.success) throw new Error(data.messageUSR);
                return data;
            },
            //Borrar un proceso de una app
            _unassignProcessFromView: async function (sAppId, sViewId, sProcessId) {
                const sApiRoute = `${this._sBaseUrl}/application/crud?ProcessType=deleteHardProcess&${this._sApiParams}`;

                const oBody = {
                    appId: sAppId,
                    viewId: sViewId, // Aquí sí pasamos el ID de la vista
                    processId: sProcessId

                };

                const res = await fetch(sApiRoute, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(oBody),
                });

                if (!res.ok) {
                    let msg = `Error HTTP ${res.status}`;
                    try { msg = (await res.json()).messageUSR || msg; } catch (e) { /* Silencioso */ }
                    throw new Error(msg);
                }

                const data = await res.json();
                if (!data.success) throw new Error(data.messageUSR);
                return data;
            },
            /**
             * @function onSearchProcesses
             * @description Filtra la tabla de Procesos basado en el texto
             * ingresado por el usuario. Busca por PROCESSID o Descripcion.
             * @param {sap.ui.base.Event} oEvent El objeto del evento (de sap.m.SearchField).
             */
            onSearchProcesses: function (oEvent) {
                // ¡A buscar! 🕵️ El usuario escribió en el SearchField de Procesos.
                const sQuery = oEvent.getParameter("query").toLowerCase();
                const aFilters = [];

                if (sQuery) {
                    // Crea un filtro OR para buscar en ambas columnas
                    aFilters.push(
                        new Filter({
                            filters: [
                                new Filter("PROCESSID", FilterOperator.Contains, sQuery), // Filtramos por ID
                                new Filter("Descripcion", FilterOperator.Contains, sQuery), // O por Descripción
                                // ¡Ojo! Otro error de sintaxis colado aquí. 
                            ],
                            and: false, // Operador OR
                        })
                    );
                }

                // Aplica el filtro al binding de las filas de la tabla
                // ¡Filtramos la tabla de procesos!
                this.byId("processesTable").getBinding("rows").filter(aFilters);
            },

        });
    }
);