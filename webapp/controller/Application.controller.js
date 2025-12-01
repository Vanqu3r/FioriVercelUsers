sap.ui.define(
    [
        // Estas son todas las librerías de UI5 que estamos usando.
        "./BaseController", // Nuestro controlador base
        "sap/m/MessageBox", // Para mostrar popups de error o éxito
        "sap/ui/model/json/JSONModel", // Para guardar todos nuestros datos
        "sap/ui/model/Filter", // Para filtrar las tablas
        "sap/ui/model/FilterOperator", // Para decir CÓMO filtrar (contiene, es igual, etc.)
        "sap/ui/core/Fragment", // Para cargar los popups (diálogos)
        "sap/ui/model/Sorter",
    ],
    function (
        BaseController,
        MessageBox,
        JSONModel,
        Filter,
        FilterOperator,
        Fragment,
        Sorter
    ) {
        "use strict"; // Para que el navegador sea más estricto con el código

        // Aquí empieza nuestro controlador
        return BaseController.extend("com.my.users.controller.Application", {
            // Privilegios se cargan dinámicamente desde catálogos

            // Esta variable va a guardar el popup (diálogo) de las Vistas.
            // Empieza en 'null' para que la carguemos solo cuando la necesitemos.
            _oViewDialog: null,

            // Esta es la API para asignar/desasignar cosas (la de 'application/crud')

            //  _sBaseUrl: "http://localhost:3333/api",
            _sBaseUrl: "https://gadev-usuarios.onrender.com/api",
            // Estos son los parámetros que siempre le pasamos a las APIs
            _getApiParams: function () {
                // Lee el tipo de base de datos del modelo de la aplicación.

                const sDBType =
                    this._oAppModel?.getProperty("/databaseType") || "MongoDB";
                return `dbserver=${sDBType}&LoggedUser=AGUIZARE`;
            },
            // onInit es la primera función que se ejecuta cuando se carga la página
            onInit: function () {
                //llama a toda la app
                this._oAppModel = this.getOwnerComponent().getModel("appModel");

                // Este JSONModel es como el "cerebro" de nuestra vista.
                // Guardamos TODO aquí para que la vista lo pueda ver.
                const oViewModel = new JSONModel({
                    applications: [], // Para el dropdown de aplicaciones
                    selectedAppId: null, // El ID de la app que elegimos

                    masterViews: [], // La lista de TODAS las vistas que existen
                    masterProcesses: [], // La lista de TODOS los procesos que existen
                    masterPrivileges: [], // La lista de TODOS los privilegios que existen
                    masterDataMap: {}, // Un mapa para guardar los datos de cada app

                    views: [], // La lista que se ve en la primera tabla
                    processesMap: {}, // Un mapa para guardar los procesos de cada vista
                    privilegesMap: {}, // Un mapa para guardar los privilegios de cada proceso

                    filteredProcesses: [], // Lo que se ve en la segunda tabla
                    filteredPrivileges: [], // Lo que se ve en la tercera tabla
                    selectedView: null, // La fila que seleccionamos en la tabla de vistas
                    selectedProcess: null, // La fila seleccionada en la tabla de procesos
                    selectedPrivilege: null, // La fila seleccionada en la tabla de privilegios

                    loading: false, // Para mostrar el spinner principal

                    // Esto es para el formulario del popup de Vistas
                    viewFormData: {
                        isEdit: false,
                        VIEWSID: "",
                        Descripcion: "",
                    },
                    // Esto es para el formulario del popup de Procesos
                    processFormData: {
                        isEdit: false,
                        PROCESSID: "",
                        Descripcion: "",
                    },
                    filters: {
                        viewFilter: "all", // Valor inicial para el filtro de vistas
                        viewSort: "default", // Valor inicial para el orden de vistas
                        processFilter: "all", // Valor inicial para el filtro de procesos
                        processSort: "default", // Valor inicial para el orden de procesos
                    },
                    search: {
                        viewQuery: "", // Para guardar el texto de búsqueda de vistas
                        processQuery: "", // Para guardar el texto de búsqueda de procesos
                    },
                    // Propiedad para resaltar dinámicamente
                    highlightState: "None", // Global para mensajes (opcional)
                });

                // Aquí conectamos nuestro "cerebro" (oViewModel) a la vista.
                this.getView().setModel(oViewModel, "viewModel");

                // Agregamos una propiedad para guardar el path de la fila destacada
                // y poder limpiarla después de unos segundos
                this._sHighlightedPath = null;

                const oRouter = this.getOwnerComponent().getRouter();
                oRouter
                    .getRoute("application")
                    .attachPatternMatched(this._onRouteMatched, this);
            },

            // Función para LIMPIAR el resaltado 
            _clearHighlight: function (sModelPath) {
                if (sModelPath) {
                    const sPathToClear = sModelPath;
                    const oModel = this.getView().getModel("viewModel");

                    setTimeout(() => {
                        const sCurrentState = oModel.getProperty(sPathToClear + "/_highlightState");

                        // MODIFICADO: Limpia si el estado es 'Warning' (Toggle) O 'Information' (Creación)
                        if (sCurrentState === "Warning" || sCurrentState === "Information") {
                            oModel.setProperty(sPathToClear + "/_highlightState", "None");
                        }

                    }, 10000); // 10 segundos
                }
            },

            _onRouteMatched: function () {
                // Llama a la función que recarga los datos desde la API
                this.loadInitialData();
            },
            /**
             * Carga los datos iniciales.
             * Llama a 3 APIs al mismo tiempo para que sea más rápido.
             */
            loadInitialData: async function () {
                const oModel = this.getView().getModel("viewModel");
                oModel.setProperty("/loading", true);
                let oAppData = null;

                // 1. Intentamos cargar la data de la App (API Propia)
                try {
                    oAppData = await this._fetchAppData();
                } catch (err) {
                    sap.m.MessageBox.error("Error al cargar aplicaciones: " + err.message + " API Propia");
                    oModel.setProperty("/loading", false); // Importante detener el loading si falla lo principal
                    return; // Si no hay oAppData, no podemos hacer nada más
                }

                // Asignación de datos de App
                if (oAppData) {
                    oModel.setProperty("/applications", oAppData.applications);
                    oModel.setProperty("/masterDataMap", oAppData.masterDataMap);
                }

                // 2. Intentamos cargar los Maestros (API Externa)
                try {
                    const [aMasterViews, aMasterProcesses, aMasterPrivileges] =
                        await Promise.all([
                            this._fetchMasterViews(),
                            this._fetchMasterProcesses(),
                            this._fetchMasterPrivileges(),
                        ]);

                    oModel.setProperty("/masterViews", aMasterViews);
                    oModel.setProperty("/masterProcesses", aMasterProcesses);
                    oModel.setProperty("/masterPrivileges", aMasterPrivileges);

                } catch (err) {
 
                    console.warn("API externa falló. Usando oAppData para reconstruir maestros.");
                    sap.m.MessageToast.show("API de catálogos no disponible. Se muestran solo datos asignados.");

                    // Usamos Map para evitar duplicados (por si una vista está en varias apps)
                    const uniqueViews = new Map();
                    const uniqueProcesses = new Map();
                    const uniquePrivileges = new Map();

                    // Recorremos el masterDataMap de oAppData
                    const masterMap = oAppData.masterDataMap || {};

                    Object.values(masterMap).forEach(appData => {

                        // A. Recolectar Vistas
                        if (appData.assignedViews) {
                            appData.assignedViews.forEach(view => {
                                // Usamos el ID como llave para no duplicar
                                if (!uniqueViews.has(view.VIEWSID)) {
                                    uniqueViews.set(view.VIEWSID, {
                                        VIEWSID: view.VIEWSID,
                                        Descripcion: view.Descripcion || view.VIEWSID // Fallback por si no viene descripción
                                    });
                                }
                            });
                        }

                        // B. Recolectar Procesos (Iteramos sobre las llaves del mapa de procesos)
                        if (appData.processesMap) {
                            Object.values(appData.processesMap).forEach(processList => {
                                processList.forEach(proc => {
                                    if (!uniqueProcesses.has(proc.PROCESSID)) {
                                        uniqueProcesses.set(proc.PROCESSID, {
                                            PROCESSID: proc.PROCESSID,
                                            Descripcion: proc.Descripcion || proc.PROCESSID
                                        });
                                    }
                                });
                            });
                        }

                        // C. Recolectar Privilegios
                        if (appData.privilegesMap) {
                            Object.values(appData.privilegesMap).forEach(privList => {
                                privList.forEach(priv => {
                                    // Asumo que el campo es PRIVILEGIEID basado en tu XML
                                    const privID = priv.PRIVILEGIEID || priv.ID;
                                    if (privID && !uniquePrivileges.has(privID)) {
                                        uniquePrivileges.set(privID, {
                                            PRIVILEGIEID: privID,
                                            Descripcion: priv.Descripcion || privID
                                        });
                                    }
                                });
                            });
                        }
                    });

                    // Convertimos los mapas a arrays y los guardamos en el modelo
                    oModel.setProperty("/masterViews", Array.from(uniqueViews.values()));
                    oModel.setProperty("/masterProcesses", Array.from(uniqueProcesses.values()));
                    oModel.setProperty("/masterPrivileges", Array.from(uniquePrivileges.values()));
                } finally {
                    // Quitamos el loading pase lo que pase
                    oModel.setProperty("/loading", false);
                }
            },
            /**
             * Se ejecuta cuando elegimos una app del dropdown.
             */
            onAppSelectionChange: function (oEvent) {
                const oModel = this.getView().getModel("viewModel");
                // Obtenemos el ID de la app que seleccionaron
                const sSelectedAppId = oEvent.getParameter("selectedItem").getKey();
                oModel.setProperty("/selectedAppId", sSelectedAppId);

                // Limpiamos todas las tablas
                this._clearSelections();
                this._clearHighlight(this._sHighlightedPath); // Limpia cualquier resaltado anterior

                try {
                    const oMasterMap = oModel.getProperty("/masterDataMap");
                    const aMasterViews = oModel.getProperty("/masterViews");

                    // Buscamos los datos de ESA app en el mapa que cargamos al inicio.
                    const oAppData = oMasterMap[sSelectedAppId] || {
                        // Si no tiene nada, usamos estos valores vacíos para que no truene.
                        assignedViews: [],
                        processesMap: {},
                        privilegesMap: {},
                    };

                    // Creamos un 'Set' con los IDs de las vistas asignadas.
                    // Un 'Set' es como una lista pero súper rápida para buscar.
                    const aAssignedViewIds = new Set(
                        oAppData.assignedViews.map((v) => v.VIEWSID)
                    );

                    // Recorremos la lista maestra de vistas...
                    const aTableViews = aMasterViews.map((oMasterView) => ({
                        ...oMasterView, // Copiamos los datos de la vista (ID, Descripcion)
                        // ...y le agregamos la 'isAssigned' (true o false)
                        isAssigned: aAssignedViewIds.has(oMasterView.VIEWSID),
                        _busy: false, // para el spinner de cada fila
                        _highlightState: "None", // <-- AÑADIDO: Estado de Resaltado
                    }));

                    // Ponemos la lista final en el modelo (la tabla 1 se actualiza)
                    oModel.setProperty("/views", aTableViews);
                    // Guardamos los mapas de esta app para usarlos después
                    oModel.setProperty("/processesMap", oAppData.processesMap);
                    oModel.setProperty("/privilegesMap", oAppData.privilegesMap);
                    this.onFilterOrSortViews();
                } catch (err) {
                    MessageBox.error("Error al procesar los datos: " + err.message);
                    oModel.setProperty("/views", []);
                }
            },

            /**
             * Se ejecuta cuando marcamos/desmarcamos el checkbox en la tabla de Vistas.
             */
            onAssignViewToggle: async function (oEvent) {
                const oModel = this.getView().getModel("viewModel");
                // 'true' si lo marcaron, 'false' si lo desmarcaron
                const bSelected = oEvent.getParameter("selected");
                // La fila en la que hicieron clic
                const oContext = oEvent.getSource().getBindingContext("viewModel");
                const oView = oContext.getObject(); // Los datos de esa fila
                const sAppId = oModel.getProperty("/selectedAppId");
                const sPath = oContext.getPath(); // Path de la fila

                if (!sAppId) return; // Por si acaso no hay app seleccionada

                // Limpiamos resaltado anterior (si existe)
                this._clearHighlight(this._sHighlightedPath);

                // Ponemos el spinner solo en esta fila
                oModel.setProperty(sPath + "/_busy", true);

                try {
                    if (bSelected) {
                        // Si lo marcaron, llamamos a la API para asignar
                        await this._assignViewToApp(sAppId, oView.VIEWSID);
                        MessageBox.success(`Vista "${oView.Descripcion}" asignada.`);
                    } else {
                        // Si lo desmarcaron, llamamos a la API para desasignar
                        await this._unassignViewFromApp(sAppId, oView.VIEWSID);
                        MessageBox.warning(`Vista "${oView.Descripcion}" desasignada.`);

                        // Si desasignan la vista que estábamos viendo, limpiamos las otras tablas
                        if (
                            oModel.getProperty("/selectedView")?.VIEWSID === oView.VIEWSID
                        ) {
                            this._clearProcessAndPrivilegeSelection();
                        }
                    }

                    // Establecer Resaltado NARANJA (Advertencia) por 10 segundos
                    oModel.setProperty(sPath + "/_highlightState", "Warning");
                    this._sHighlightedPath = sPath;
                    this._clearHighlight(sPath);

                } catch (err) {
                    MessageBox.error("Error al actualizar la asignación: " + err.message);

                    // Si la API falla, regresamos el checkbox a como estaba.
                    oModel.setProperty(sPath + "/isAssigned", !bSelected);
                } finally {
                    // Quitamos el spinner de la fila
                    oModel.setProperty(sPath + "/_busy", false);
                }
            },

            /**
             * Se ejecuta cuando hacemos clic en una fila de la tabla de Vistas.
             */
            onViewSelectionChange: function (oEvent) {
                const oModel = this.getView().getModel("viewModel");
                const oContext = oEvent.getParameter("rowContext"); // La fila seleccionada
                const oViewsTable = this.byId("viewsTable");

                const oSelectedView = oModel.getProperty("/selectedView");

                // 1. Limpieza de la fila PREVIAMENTE seleccionada (Si tenía Warning por selección)
                if (oSelectedView && oSelectedView.sPath) {
                    const sCurrentHighlight = oModel.getProperty(oSelectedView.sPath + "/_highlightState");
                    // Se mantiene por si había otro tipo de highlight
                    if (sCurrentHighlight === "Warning") {
                        oModel.setProperty(oSelectedView.sPath + "/_highlightState", "None");
                    }
                }

                // Limpiamos las tablas de abajo
                this._clearProcessAndPrivilegeSelection();

                // ----------------------------------------------------
                // Lógica para la NUEVA selección
                // ----------------------------------------------------
                if (!oContext) {
                    // Si no hay contexto (deselección manual), terminamos aquí.
                    oModel.setProperty("/selectedView", null);
                    return;
                }

                // Obtenemos la ruta y creamos el objeto de la nueva selección
                const sPath = oContext.getPath();
                const oNewSelectedView = {
                    ...oContext.getObject(),
                    sPath: sPath // Guardamos el path para limpiar después
                };
                oModel.setProperty("/selectedView", oNewSelectedView);

                // 2. Lógica de Negocio: No permitir selección si la vista no está asignada
                if (!oNewSelectedView.isAssigned) {
                    MessageBox.information(
                        "Esta vista aún no está asignada. Activa la casilla para gestionarla."
                    );
                    // Deseleccionamos la fila en la tabla y en el modelo
                    oViewsTable.clearSelection();
                    oModel.setProperty("/selectedView", null);
                    return;
                }

                // ELIMINADO: Ya no se aplica Resaltado NARANJA (Warning) por solo seleccionar.

                // --- Lógica para llenar la tabla de Procesos ---

                // 1. Traemos la lista maestra de TODOS los procesos
                const aMasterProcesses = oModel.getProperty("/masterProcesses");

                // 2. Traemos los procesos que SÍ están asignados a esta vista
                const oProcessesMap = oModel.getProperty("/processesMap");
                const aAssignedProcesses = oProcessesMap[oNewSelectedView.VIEWSID] || [];

                // 3. Creamos un 'Set' rápido para buscar
                const aAssignedProcessIds = new Set(
                    aAssignedProcesses.map((p) => p.PROCESSID)
                );

                // 4. Recorremos la lista maestra y marcamos los asignados
                const aTableProcesses = aMasterProcesses.map((oMasterProcess) => ({
                    ...oMasterProcess,
                    isAssigned: aAssignedProcessIds.has(oMasterProcess.PROCESSID),
                    _busy: false,
                    _highlightState: "None",
                }));

                // 5. Ponemos la lista en la tabla 2
                oModel.setProperty("/filteredProcesses", aTableProcesses);
                this.onFilterOrSortProcesses();
            },
            /**
             * Se ejecuta cuando hacemos clic en una fila de la tabla de Procesos.
             */
            onProcessSelectionChange: function (oEvent) {
                const oModel = this.getView().getModel("viewModel");
                const oContext = oEvent.getParameter("rowContext");
                const oProcessesTable = this.byId("processesTable");

                const oSelectedProcess = oModel.getProperty("/selectedProcess");

                // 1. Limpieza de la fila PREVIAMENTE seleccionada (Si tenía Warning por selección)
                if (oSelectedProcess && oSelectedProcess.sPath) {
                    const sCurrentHighlight = oModel.getProperty(oSelectedProcess.sPath + "/_highlightState");

                    // Solo limpiamos el estado "Warning" que le daba la SELECCIÓN
                    if (sCurrentHighlight === "Warning") {
                        oModel.setProperty(oSelectedProcess.sPath + "/_highlightState", "None");
                    }
                }

                // Limpiamos la tabla 3 y la selección de privilegios
                oModel.setProperty("/filteredPrivileges", []);
                oModel.setProperty("/selectedPrivilege", null);
                this.byId("privilegesTable").clearSelection();

                // ----------------------------------------------------
                // Lógica para la NUEVA selección
                // ----------------------------------------------------
                if (!oContext) {
                    oModel.setProperty("/selectedProcess", null);
                    return;
                }

                // Obtenemos la ruta y creamos el objeto de la nueva selección
                const sPath = oContext.getPath();
                const oNewSelectedProcess = {
                    ...oContext.getObject(),
                    sPath: sPath // Guardamos el path para limpiar después
                };
                oModel.setProperty("/selectedProcess", oNewSelectedProcess);

                // 2. Si el proceso no está asignado, no permitimos seleccionarlo y salimos
                if (!oNewSelectedProcess.isAssigned) {
                    oProcessesTable.clearSelection();
                    oModel.setProperty("/selectedProcess", null);
                    return;
                }

                // ELIMINADO: Ya no se aplica Resaltado NARANJA (Warning) por solo seleccionar.

                // --- Lógica para llenar la tabla de Privilegios ---

                // 1. Traemos la lista de privilegios desde el modelo cargado por la API
                const aMasterPrivileges = oModel.getProperty("/masterPrivileges") || [];

                // 2. Traemos los privilegios que SÍ están asignados a este proceso
                const oPrivilegesMap = oModel.getProperty("/privilegesMap");
                const aAssignedPrivileges =
                    oPrivilegesMap[oNewSelectedProcess.PROCESSID] || [];

                // 3. Creamos un 'Set' rápido
                const aAssignedPrivilegeIds = new Set(
                    aAssignedPrivileges.map((p) => p.PRIVILEGIEID)
                );

                // 4. Recorremos la lista estática y marcamos los asignados
                const aTablePrivileges = aMasterPrivileges.map((oMasterPriv) => ({
                    ...oMasterPriv,
                    isAssigned: aAssignedPrivilegeIds.has(oMasterPriv.PRIVILEGIEID),
                    _busy: false,
                    _highlightState: "None",
                }));

                // 5. Ponemos la lista en la tabla 3
                oModel.setProperty("/filteredPrivileges", aTablePrivileges);
            },
            /**
             * Se ejecuta cuando hacemos clic en una fila de la tabla de Privilegios.
             */
            onPrivilegeSelectionChange: function (oEvent) {
                // Aquí ya no hay más tablas, solo guardamos qué fila seleccionaron
                const oContext = oEvent.getParameter("rowContext");
                this.getView()
                    .getModel("viewModel")
                    .setProperty(
                        "/selectedPrivilege",
                        oContext ? oContext.getObject() : null
                    );
            },

            /**
             * Se ejecuta cuando escribimos en el buscador de Vistas.
             */
            onSearchViews: function (oEvent) {
                const sQuery = oEvent.getParameter("newValue");
                this.getView()
                    .getModel("viewModel")
                    .setProperty("/search/viewQuery", sQuery);
                this.onFilterOrSortViews(); // Llama a la función central
            },

            /**
             * Esta función carga el popup de Vistas (el fragmento XML).
             * Es "lazy", o sea, solo lo carga la primera vez que se usa.
             */
            _getDialog: function () {
                if (!this._oViewDialog) {
                    this._oViewDialog = this.loadFragment({
                        id: this.getView().getId(), // Utiliza el ID de la Vista principal
                        name: "com.my.users.fragment.ViewDialog",
                        controller: this,
                    }).then((oDialog) => {
                        this.getView().addDependent(oDialog);
                        return oDialog;
                    });
                }
                return this._oViewDialog;
            },

            /**
             * Se ejecuta cuando damos clic en el botón '+' de Vistas.
             */
            onCreateView: function () {
                // Limpiamos los datos del formulario (por si tenía datos de una edición)
                this.getView().getModel("viewModel").setProperty("/viewFormData", {
                    isEdit: false,
                    VIEWSID: "",
                    Descripcion: "",
                });

                // Pedimos el diálogo y lo abrimos
                this._getDialog().then((oDialog) => {
                    oDialog.setTitle("Crear Nueva Vista");
                    oDialog.open();
                });
            },

            /**
             * Se ejecuta cuando damos clic en el botón 'Editar' de Vistas.
             */
            onEditView: function () {
                // Obtenemos la fila que está seleccionada
                const oSelectedView = this.getView()
                    .getModel("viewModel")
                    .getProperty("/selectedView");

                if (!oSelectedView) {
                    // Si no hay nada seleccionado, avisamos
                    MessageBox.warning("Selecciona una vista para editar.");
                    return;
                }

                // Ponemos los datos de la fila en el formulario
                this.getView()
                    .getModel("viewModel")
                    .setProperty("/viewFormData", {
                        isEdit: true, // Ponemos la bandera de 'editar'
                        ...oSelectedView, // Copiamos los datos (VIEWSID, Descripcion)
                    });

                // Abrimos el popup
                this._getDialog().then((oDialog) => {
                    oDialog.setTitle("Editar Vista");
                    oDialog.open();
                });
            },

            /**
             * Se ejecuta cuando damos clic en 'Cancelar' en el popup de Vistas.
             */
            onCloseDialog: function () {
                this._getDialog().then((oDialog) => oDialog.close());
            },

            /**
             * Se ejecuta cuando damos clic en 'Guardar' en el popup de Vistas.
             */
            onSaveView: async function () {
                const oModel = this.getView().getModel("viewModel");
                const oFormData = oModel.getProperty("/viewFormData");
                const bIsNew = !oFormData.isEdit; // Variable para saber si es creación

                let sHighlightPath = null;

                try {
                    if (oFormData.isEdit) {
                        await this._updateMasterLabel("IdVistas", oFormData);
                        MessageBox.success(`Vista "${oFormData.Descripcion}" actualizada.`);
                    } else {
                        await this._createMasterView(oFormData);
                        MessageBox.success("Vista creada.");
                    }

                    // Cerramos el popup
                    this.onCloseDialog();

                    // Volvemos a cargar la lista maestra de vistas
                    const aMasterViews = await this._fetchMasterViews();
                    oModel.setProperty("/masterViews", aMasterViews);

                    //  Forzamos que la tabla 1 se actualice
                    let oAppSelector = this.byId("appSelector");
                    let oSelectedItem = oAppSelector ? oAppSelector.getSelectedItem() : null;

                    if (oModel.getProperty("/selectedAppId") && oSelectedItem) {

                        // Si era una vista NUEVA, la buscamos para resaltarla
                        if (bIsNew) {
                            const aCurrentViews = oModel.getProperty("/views");
                            const iNewIndex = aCurrentViews.findIndex(v => v.VIEWSID === oFormData.VIEWSID);
                            if (iNewIndex !== -1) {
                                // Encontramos el índice, armamos el path para el resaltado
                                sHighlightPath = `/views/${iNewIndex}`;
                            }
                        }


                        oAppSelector.fireEvent("change", {
                            selectedItem: oSelectedItem,
                        });
                    }


                    if (sHighlightPath) {
                        this._clearHighlight(this._sHighlightedPath); // Limpiamos el anterior (si existe)
                        oModel.setProperty(sHighlightPath + "/_highlightState", "Information");
                        this._sHighlightedPath = sHighlightPath;
                        this._clearHighlight(sHighlightPath);
                    }


                } catch (err) {
                    MessageBox.error(err.message || "Error al guardar.");
                }
            },

            // --- Funciones del Popup de Procesos ---

            _getProcessDialog: function () {
                if (!this._oProcessDialog) {
                    this._oProcessDialog = this.loadFragment({
                        // Agregamos un sufijo único al ID de la vista
                        id: this.getView().getId() + "-Process",
                        name: "com.my.users.fragment.ProcessDialog",
                        controller: this,
                    }).then((oDialog) => {
                        this.getView().addDependent(oDialog);
                        return oDialog;
                    });
                }
                return this._oProcessDialog;
            },

            onCreateProcess: function () {
                // Limpiamos el formulario de procesos
                this.getView().getModel("viewModel").setProperty("/processFormData", {
                    isEdit: false,
                    PROCESSID: "",
                    Descripcion: "",
                });

                // Abrimos el popup de procesos
                this._getProcessDialog().then((oDialog) => {
                    oDialog.setTitle("Crear Nuevo Proceso");
                    oDialog.open();
                });
            },

            onEditProcess: function () {
                const oSelectedProcess = this.getView()
                    .getModel("viewModel")
                    .getProperty("/selectedProcess");

                if (!oSelectedProcess) {
                    MessageBox.warning("Selecciona un proceso para editar.");
                    return;
                }

                // Ponemos los datos del proceso en el formulario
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

            onCloseProcessDialog: function () {
                this._getProcessDialog().then((oDialog) => oDialog.close());
            },

            onSaveProcess: async function () {
                const oModel = this.getView().getModel("viewModel");
                const oFormData = oModel.getProperty("/processFormData"); // Usamos processFormData
                const bIsNew = !oFormData.isEdit; // Variable para saber si es creación

                let sHighlightPath = null;

                try {
                    if (oFormData.isEdit) {
                        await this._updateMasterLabel("IdProcesos", oFormData);
                        MessageBox.success(
                            `Proceso "${oFormData.Descripcion}" actualizado.`
                        );
                    } else {
                        await this._createMasterProcess(oFormData);
                        MessageBox.success("Proceso creado.");
                    }

                    this.onCloseProcessDialog();

                    // Recargamos la lista maestra de procesos
                    const aMasterProcesses = await this._fetchMasterProcesses();
                    oModel.setProperty("/masterProcesses", aMasterProcesses);

                    //  Forzamos que la tabla 2 se actualice
                    const oViewsTable = this.byId("viewsTable");
                    const iSelectedIndex = oViewsTable.getSelectedIndex();

                    let oSelectedViewContext = null;

                    if (iSelectedIndex !== -1) {
                        oSelectedViewContext =
                            oViewsTable.getContextByIndex(iSelectedIndex);

                        // Si era un proceso NUEVO, lo buscamos para resaltarlo
                        if (bIsNew) {
                            const aCurrentProcesses = oModel.getProperty("/filteredProcesses");
                            const iNewIndex = aCurrentProcesses.findIndex(p => p.PROCESSID === oFormData.PROCESSID);
                            if (iNewIndex !== -1) {
                                // Encontramos el índice, armamos el path para el resaltado
                                sHighlightPath = `/filteredProcesses/${iNewIndex}`;
                            }
                        }

                        // Hacemos como que volvimos a seleccionar la vista (refresca la tabla 2)
                        this.onViewSelectionChange({
                            getParameter: (sParam) =>
                                sParam === "rowContext" ? oSelectedViewContext : null,
                        });
                    }

                    if (sHighlightPath) {
                        this._clearHighlight(this._sHighlightedPath); // Limpiamos el anterior (si existe)
                        oModel.setProperty(sHighlightPath + "/_highlightState", "Information");
                        this._sHighlightedPath = sHighlightPath;
                        this._clearHighlight(sHighlightPath);
                    }


                } catch (err) {
                    MessageBox.error(err.message || "Error al guardar el proceso.");
                }
            },

            /**
             * Llama a la API de Catálogos para CREAR una nueva Vista.
             */
            _createMasterView: async function (oViewData) {
                // Esta es la API de Catálogos de Azure
                const sApiRoute =
                    "https://api4papalotescatalogos-bmgjbvgjdhf6eafj.mexicocentral-01.azurewebsites.net/api/cat/crudLabelsValues?ProcessType=CRUD&LoggedUser=MIGUELLOPEZ&DBServer=MongoDB";

                // Armamos el 'body' que nos pidieron
                const oBody = {
                    operations: [
                        {
                            collection: "values",
                            action: "CREATE",
                            payload: {
                                IDETIQUETA: "IdVistas", // Fijo para vistas
                                IDVALOR: oViewData.VIEWSID, // Del formulario
                                VALOR: oViewData.VIEWSID, // Del formulario
                                ALIAS: oViewData.VIEWSID, // Del formulario
                                DESCRIPCION: oViewData.Descripcion, // Del formulario
                            },
                        },
                    ],
                };

                // Para ver en consola qué estamos mandando
                console.log("Creating master view with body:", oBody);

                // Llamamos a la API
                const res = await fetch(sApiRoute, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(oBody),
                });

                // Manejo de errores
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
             * Llama a la API de Catálogos para CREAR un nuevo Proceso.
             */
            _createMasterProcess: async function (oProcessData) {
                // Es la misma API, solo cambia el payload
                const sApiRoute = `https://api4papalotescatalogos-bmgjbvgjdhf6eafj.mexicocentral-01.azurewebsites.net/api/cat/crudLabelsValues?ProcessType=CRUD&LoggedUser=MIGUELLOPEZ&DBServer=MongoDB`;

                const oBody = {
                    operations: [
                        {
                            collection: "values",
                            action: "CREATE",
                            payload: {
                                IDETIQUETA: "IdProcesos", // Fijo para procesos
                                IDVALOR: oProcessData.PROCESSID, // Del formulario
                                VALOR: oProcessData.PROCESSID, // Del formulario
                                ALIAS: oProcessData.PROCESSID, // Del formulario
                                DESCRIPCION: oProcessData.Descripcion, // Del formulario
                            },
                        },
                    ],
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
             * Muestra un popup para confirmar el borrado de una Vista.
             */
            onDeleteView: function () {
                const oModel = this.getView().getModel("viewModel");
                const oSelectedView = oModel.getProperty("/selectedView");
                if (!oSelectedView) {
                    MessageBox.warning("Selecciona una vista para eliminar.");
                    return;
                }

                // Muestra el popup de "Estás seguro?"
                MessageBox.confirm(
                    `¿Eliminar la vista "${oSelectedView.Descripcion}" (ID: ${oSelectedView.VIEWSID})?`,
                    {
                        title: "Confirmación",
                        onClose: async function (sAction) {
                            if (sAction === MessageBox.Action.OK) {
                                oModel.setProperty("/loading", true); // Muestra spinner principal
                                try {
                                    await this._deleteMasterLabel(oSelectedView.VIEWSID);

                                    MessageBox.success(
                                        `Vista "${oSelectedView.VIEWSID}" eliminada correctamente.`
                                    );
                                    this._clearSelections(); // Limpia la selección

                                    // Volvemos a cargar la lista maestra de vistas
                                    const aMasterViews = await this._fetchMasterViews();
                                    oModel.setProperty("/masterViews", aMasterViews);

                                    // Si hay una App seleccionada, simulamos el cambio para recargar la tabla 1
                                    if (oModel.getProperty("/selectedAppId")) {
                                        this.onAppSelectionChange({
                                            getParameter: () => ({
                                                getKey: () => oModel.getProperty("/selectedAppId"),
                                            }),
                                        });
                                    }
                                } catch (err) {
                                    MessageBox.error(
                                        err.message || "Error al eliminar la vista."
                                    );
                                } finally {
                                    oModel.setProperty("/loading", false); // Oculta spinner principal
                                }
                            }
                        }.bind(this),
                    }
                );
            },

            /**
             * Muestra un popup para confirmar el borrado de un Proceso.
             */

            onDeleteProcess: function () {
                const oModel = this.getView().getModel("viewModel");
                const oSelectedProcess = oModel.getProperty("/selectedProcess");
                if (!oSelectedProcess) {
                    MessageBox.warning("Selecciona un proceso para eliminar.");
                    return;
                }

                MessageBox.confirm(
                    `¿Eliminar el proceso "${oSelectedProcess.Descripcion}" (ID: ${oSelectedProcess.PROCESSID})?`,
                    {
                        title: "Confirmación",
                        //  Usamos una función de flecha (=>) para que 'this' funcione
                        onClose: async (sAction) => {
                            if (sAction === MessageBox.Action.OK) {
                                oModel.setProperty("/loading", true);
                                try {
                                    await this._deleteMasterLabel(oSelectedProcess.PROCESSID);

                                    MessageBox.success(
                                        `Proceso "${oSelectedProcess.PROCESSID}" eliminado correctamente.`
                                    );
                                    this._clearProcessAndPrivilegeSelection();

                                    // Recargamos la lista maestra de procesos
                                    const aMasterProcesses = await this._fetchMasterProcesses();
                                    oModel.setProperty("/masterProcesses", aMasterProcesses);

                                    //  Forzamos que la tabla de procesos se actualice
                                    const oViewsTable = this.byId("viewsTable");
                                    const iSelectedIndex = oViewsTable.getSelectedIndex();
                                    if (iSelectedIndex !== -1) {
                                        const oSelectedViewContext =
                                            oViewsTable.getContextByIndex(iSelectedIndex);
                                        this.onViewSelectionChange({
                                            getParameter: (sParam) =>
                                                sParam === "rowContext" ? oSelectedViewContext : null,
                                        });
                                    }
                                } catch (err) {
                                    MessageBox.error(
                                        err.message || "Error al eliminar el proceso."
                                    );
                                } finally {
                                    oModel.setProperty("/loading", false);
                                }
                            }
                        },
                    }
                );
            },

            /**
             * Función para limpiar todas las tablas
             */
            _clearSelections: function () {
                const oModel = this.getView().getModel("viewModel");
                oModel.setProperty("/views", []);
                oModel.setProperty("/selectedView", null);
                this._clearProcessAndPrivilegeSelection(); // Llama a la otra función de limpiar
            },

            /**
             * Función para limpiar solo las tablas 2 y 3
             */
            _clearProcessAndPrivilegeSelection: function () {
                const oModel = this.getView().getModel("viewModel");
                oModel.setProperty("/selectedProcess", null);
                oModel.setProperty("/selectedPrivilege", null);
                oModel.setProperty("/filteredProcesses", []); // Limpia tabla 2
                oModel.setProperty("/filteredPrivileges", []); // Limpia tabla 3
                this.byId("processesTable").clearSelection();
                this.byId("privilegesTable").clearSelection();
            },

            // --- SECCIÓN DE LLAMADAS A API ---

            /**
             * La API trae TODAS las asignaciones de apps, vistas, procesos y privilegios.
             */
            _fetchAppData: async function () {
                const sApiRoute = `${this._sBaseUrl
                    }/application/crud?ProcessType=getAplications&${this._getApiParams()}`;

                const res = await fetch(sApiRoute, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({}),
                });

                if (!res.ok)
                    throw new Error(`Error HTTP ${res.status} al cargar aplicaciones`);

                const data = await res.json();
                if (!data.success || !data.data[0].dataRes) {
                    throw new Error(
                        data.messageUSR || "No se pudieron cargar las aplicaciones"
                    );
                }

                const aAllAppsData = data.data[0].dataRes;
                const aApplications = [];
                const oMasterMap = {};

                // Recorremos las apps
                aAllAppsData.forEach((app) => {
                    aApplications.push({
                        APPID: app.APPID,
                        NAME: app.NAME,
                    });

                    const aAssignedViews = [];
                    const oProcessesMap = {};
                    const oPrivilegesMap = {}; // Mapa para privilegios

                    // Recorremos las vistas de esta app
                    (app.VIEWS || []).forEach((view) => {
                        aAssignedViews.push({ VIEWSID: view.VIEWSID });

                        const aProcesses = [];
                        // Recorremos los procesos de esta vista
                        (view.PROCESS || []).forEach((proc) => {
                            aProcesses.push({
                                PROCESSID: proc.PROCESSID,
                                Descripcion: proc.PROCESSID, // La API no trae descripción, usamos el ID
                            });

                            // --- Esta es la parte que corregimos ---
                            const aPrivileges = [];
                            // Recorremos los privilegios de este proceso
                            // (El backend lo tiene como PRIVILEGE, no PRIVILEGES)
                            (proc.PRIVILEGE || []).forEach((priv) => {
                                aPrivileges.push({
                                    // Guardamos con 'PRIVILEGEID' para que coincida con la lógica
                                    PRIVILEGIEID: priv.PRIVILEGEID,
                                    Descripcion: priv.PRIVILEGEID,
                                });
                            });
                            // Guardamos los privilegios de ESTE proceso
                            oPrivilegesMap[proc.PROCESSID] = aPrivileges;
                        });
                        // Guardamos los procesos de ESTA vista
                        oProcessesMap[view.VIEWSID] = aProcesses;
                    });

                    // Guardamos todo en el mapa maestro
                    oMasterMap[app.APPID] = {
                        assignedViews: aAssignedViews,
                        processesMap: oProcessesMap,
                        privilegesMap: oPrivilegesMap, // Guardamos el mapa de privilegios
                    };
                });

                // Devolvemos la lista de apps y el mapa gigante
                return { applications: aApplications, masterDataMap: oMasterMap };
            },

            /**
             * Trae la lista maestra de Vistas desde la API de Catálogos .
             */
            _fetchMasterViews: async function () {
                const sApiRoute =
                    "https://api4papalotescatalogos-bmgjbvgjdhf6eafj.mexicocentral-01.azurewebsites.net/api/cat/crudLabelsValues?ProcessType=GetAll&LoggedUser=MIGUELLOPEZ&DBServer=MongoDB&IDETIQUETA=IdVistas";

                // Esta API usa POST para traer datos (raro, pero así es)
                const res = await fetch(sApiRoute, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({}),
                });

                if (!res.ok)
                    throw new Error(
                        `Error HTTP ${res.status} al cargar las vistas maestras`
                    );

                const data = await res.json();
                if (!data.success) {
                    throw new Error(
                        data.messageUSR || "La API de catálogos (vistas) no tuvo éxito"
                    );
                }

                // La respuesta es un array, buscamos nuestros datos
                const aValores = data.data[0]?.dataRes;
                if (!aValores) {
                    console.warn(
                        "No se encontró el array 'dataRes' en catálogos (vistas)"
                    );
                    return [];
                }

                // Buscamos el objeto que tiene la etiqueta "IdVistas"
                const oVistasData = aValores.find(
                    (item) => item.IDETIQUETA === "IdVistas"
                );

                if (!oVistasData || !oVistasData.valores) {
                    console.warn(
                        "No se encontró 'IdVistas' o sus 'valores' en la respuesta"
                    );
                    return [];
                }

                // Devolvemos solo la lista de 'valores'
                return oVistasData.valores.map((view) => ({
                    VIEWSID: view.ALIAS, // Usamos ALIAS como ID
                    Descripcion: view.DESCRIPCION,
                }));
            },

            /**
             * Trae la lista maestra de Procesos desde la API de Catálogos.
             */
            _fetchMasterProcesses: async function () {
                const sApiRoute =
                    "https://api4papalotescatalogos-bmgjbvgjdhf6eafj.mexicocentral-01.azurewebsites.net/api/cat/crudLabelsValues?ProcessType=GetAll&LoggedUser=MIGUELLOPEZ&DBServer=MongoDB&IDETIQUETA=IdProcesos";

                const res = await fetch(sApiRoute, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({}),
                });
                if (!res.ok)
                    throw new Error(
                        `Error HTTP ${res.status} al cargar los procesos maestros`
                    );

                const data = await res.json();
                if (!data.success) {
                    throw new Error(
                        data.messageUSR || "La API de catálogos (procesos) no tuvo éxito"
                    );
                }

                const aDataRes = data.data[0]?.dataRes;
                if (!aDataRes || aDataRes.length === 0) {
                    console.warn("No se encontró 'dataRes' en catálogos (procesos)");
                    return [];
                }

                // Buscamos el objeto que tiene la etiqueta "IdProcesos"
                const oProcesosData = aDataRes.find(
                    (item) => item.IDETIQUETA === "IdProcesos"
                );

                if (!oProcesosData || !oProcesosData.valores) {
                    console.warn(
                        "No se encontró 'IdProcesos' o sus 'valores' en la respuesta"
                    );
                    return [];
                }

                // Devolvemos la lista de 'valores'
                return oProcesosData.valores.map((process) => ({
                    PROCESSID: process.IDVALOR,
                    Descripcion: process.DESCRIPCION,
                }));
            },

            /**
             * Trae la lista maestra de Privilegios desde la API de Catálogos.
             */
            _fetchMasterPrivileges: async function () {
                const sApiRoute =
                    "https://api4papalotescatalogos-bmgjbvgjdhf6eafj.mexicocentral-01.azurewebsites.net/api/cat/crudLabelsValues?ProcessType=GetAll&LoggedUser=MIGUELLOPEZ&DBServer=MongoDB&IDETIQUETA=IdPrivilegios";

                const res = await fetch(sApiRoute, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({}),
                });
                if (!res.ok)
                    throw new Error(
                        `Error HTTP ${res.status} al cargar los privilegios maestros`
                    );

                const data = await res.json();
                if (!data.success) {
                    throw new Error(
                        data.messageUSR || "La API de catálogos (privilegios) no tuvo éxito"
                    );
                }

                const aDataRes = data.data[0]?.dataRes;
                if (!aDataRes || aDataRes.length === 0) {
                    console.warn("No se encontró 'dataRes' en catálogos (privilegios)");
                    return [];
                }

                // Buscamos el objeto que tiene la etiqueta "IdPrivilegios"
                const oPrivilegiosData = aDataRes.find(
                    (item) => item.IDETIQUETA === "IdPrivilegios"
                );

                if (!oPrivilegiosData || !oPrivilegiosData.valores) {
                    console.warn(
                        "No se encontró 'IdPrivilegios' o sus 'valores' en la respuesta"
                    );
                    return [];
                }

                // Devolvemos la lista de 'valores'
                return oPrivilegiosData.valores.map((priv) => ({
                    PRIVILEGIEID: priv.IDVALOR,
                    Descripcion: priv.DESCRIPCION,
                }));
            },

            /**
             * API para ASIGNAR una Vista (tabla 1).
             */
            _assignViewToApp: async function (sAppId, sViewId) {
                const sApiRoute = `${this._sBaseUrl
                    }/application/crud?ProcessType=addView&${this._getApiParams()}`;

                // El 'body' raro que necesita esta API
                const oBody = {
                    appId: sAppId,
                    viewId: "String",
                    processId: "String",
                    data: {
                        VIEWSID: sViewId,
                    },
                };

                const res = await fetch(sApiRoute, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(oBody),
                });

                if (!res.ok) {
                    let msg = `Error HTTP ${res.status}`;
                    try {
                        msg = (await res.json()).messageUSR || msg;
                    } catch (e) { }
                    throw new Error(msg);
                }

                const data = await res.json();
                if (!data.success) throw new Error(data.messageUSR);
                return data;
            },

            /**
             * API para DESASIGNAR una Vista (tabla 1).
             */
            _unassignViewFromApp: async function (sAppId, sViewId) {
                const sApiRoute = `${this._sBaseUrl
                    }/application/crud?ProcessType=deleteHardView&${this._getApiParams()}`;

                const oBody = {
                    appId: sAppId,
                    viewId: sViewId,
                    processId: "String",
                };

                const res = await fetch(sApiRoute, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(oBody),
                });

                if (!res.ok) {
                    let msg = `Error HTTP ${res.status}`;
                    try {
                        msg = (await res.json()).messageUSR || msg;
                    } catch (e) { }
                    throw new Error(msg);
                }

                const data = await res.json();
                if (!data.success) throw new Error(data.messageUSR);
                return data;
            },

            /**
             * Se ejecuta cuando marcamos/desmarcamos el checkbox en la tabla de Procesos.
             */
            onAssignProcessToggle: async function (oEvent) {
                const oModel = this.getView().getModel("viewModel");
                const bSelected = oEvent.getParameter("selected");
                const oContext = oEvent.getSource().getBindingContext("viewModel");
                const oProcess = oContext.getObject();

                const sAppId = oModel.getProperty("/selectedAppId");
                const oSelectedView = oModel.getProperty("/selectedView");

                if (!sAppId || !oSelectedView) return;

                const sViewId = oSelectedView.VIEWSID;

                // Ponemos spinner en la fila
                oModel.setProperty(oContext.getPath() + "/_busy", true);

                try {
                    if (bSelected) {
                        // ASIGNAR
                        await this._assignProcessToView(
                            sAppId,
                            sViewId,
                            oProcess.PROCESSID
                        );
                        MessageBox.success(`Proceso "${oProcess.PROCESSID}" asignado.`);

                        // Actualizamos nuestro mapa local (para no tener que recargar todo)
                        const oProcessesMap = oModel.getProperty("/processesMap");
                        const aCurrentProcesses = oProcessesMap[sViewId] || [];
                        aCurrentProcesses.push({
                            PROCESSID: oProcess.PROCESSID,
                            Descripcion: oProcess.Descripcion,
                        });
                        oModel.setProperty(`/processesMap/${sViewId}`, aCurrentProcesses);

                        // Aplicamos el resaltado temporal
                        oModel.setProperty(oContext.getPath() + "/_highlightState", "Warning");
                        this._clearHighlight(oContext.getPath());

                    } else {
                        // DESASIGNAR
                        await this._unassignProcessFromView(
                            sAppId,
                            sViewId,
                            oProcess.PROCESSID
                        );
                        MessageBox.warning(
                            `Proceso "${oProcess.PROCESSID}" desasignado.`
                        );

                        // Actualizamos nuestro mapa local (quitando el proceso)
                        const oProcessesMap = oModel.getProperty("/processesMap");
                        let aCurrentProcesses = oProcessesMap[sViewId] || [];
                        aCurrentProcesses = aCurrentProcesses.filter(
                            (p) => p.PROCESSID !== oProcess.PROCESSID
                        );
                        oModel.setProperty(`/processesMap/${sViewId}`, aCurrentProcesses);

                        // Si desasignamos el proceso que estábamos viendo, limpiamos la tabla 3
                        if (
                            oModel.getProperty("/selectedProcess")?.PROCESSID ===
                            oProcess.PROCESSID
                        ) {
                            this._clearPrivilegeSelection();
                        }

                        // Aplicamos el resaltado temporal
                        oModel.setProperty(oContext.getPath() + "/_highlightState", "Warning");
                        this._clearHighlight(oContext.getPath());
                    }
                } catch (err) {
                    MessageBox.error("Error al actualizar la asignación: " + err.message);
                    // Revertimos el checkbox
                    oModel.setProperty(oContext.getPath() + "/isAssigned", !bSelected);
                } finally {
                    // Quitamos el spinner de la fila
                    oModel.setProperty(oContext.getPath() + "/_busy", false);
                }
            },

            // Función para limpiar solo la tabla 3
            _clearPrivilegeSelection: function () {
                const oModel = this.getView().getModel("viewModel");
                oModel.setProperty("/selectedPrivilege", null);
                oModel.setProperty("/filteredPrivileges", []); // Limpia tabla
                this.byId("privilegesTable").clearSelection();
            },

            /**
             * API para ASIGNAR un Proceso (tabla 2).
             */
            _assignProcessToView: async function (sAppId, sViewId, sProcessId) {
                const sApiRoute = `${this._sBaseUrl
                    }/application/crud?ProcessType=addProcess&${this._getApiParams()}`;

                const oBody = {
                    appId: sAppId,
                    viewId: sViewId,
                    processId: sProcessId,
                };

                const res = await fetch(sApiRoute, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(oBody),
                });

                if (!res.ok) {
                    let msg = `Error HTTP ${res.status}`;
                    try {
                        msg = (await res.json()).messageUSR || msg;
                    } catch (e) { }
                    throw new Error(msg);
                }

                const data = await res.json();
                if (!data.success) throw new Error(data.messageUSR);
                return data;
            },

            /**
             * API para DESASIGNAR un Proceso (tabla 2).
             */
            _unassignProcessFromView: async function (sAppId, sViewId, sProcessId) {
                const sApiRoute = `${this._sBaseUrl
                    }/application/crud?ProcessType=deleteHardProcess&${this._getApiParams()}`;

                const oBody = {
                    appId: sAppId,
                    viewId: sViewId,
                    processId: sProcessId,
                };

                const res = await fetch(sApiRoute, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(oBody),
                });

                if (!res.ok) {
                    let msg = `Error HTTP ${res.status}`;
                    try {
                        msg = (await res.json()).messageUSR || msg;
                    } catch (e) { }
                    throw new Error(msg);
                }

                const data = await res.json();
                if (!data.success) throw new Error(data.messageUSR);
                return data;
            },

            /**
             * Se ejecuta cuando escribimos en el buscador de Procesos.
             */
            onSearchProcesses: function (oEvent) {
                const sQuery = oEvent.getParameter("newValue");
                this.getView()
                    .getModel("viewModel")
                    .setProperty("/search/processQuery", sQuery);
                this.onFilterOrSortProcesses(); // Llama a la función central
            },
            // --- SECCIÓN DE ASIGNACIÓN DE PRIVILEGIOS ---

            /**
             * Se ejecuta cuando marcamos/desmarcamos el checkbox en la tabla de Privilegios.
             */
            onAssignPrivilegeToggle: async function (oEvent) {
                const oModel = this.getView().getModel("viewModel");
                const bSelected = oEvent.getParameter("selected");
                const oContext = oEvent.getSource().getBindingContext("viewModel");
                const oPrivilege = oContext.getObject();

                // Necesitamos los 3 IDs
                const sAppId = oModel.getProperty("/selectedAppId");
                const oSelectedView = oModel.getProperty("/selectedView");
                const oSelectedProcess = oModel.getProperty("/selectedProcess");

                if (!sAppId || !oSelectedView || !oSelectedProcess) return;

                const sViewId = oSelectedView.VIEWSID;
                const sProcessId = oSelectedProcess.PROCESSID;

                // Ponemos spinner en la fila
                oModel.setProperty(oContext.getPath() + "/_busy", true);

                try {
                    if (bSelected) {
                        // ASIGNAR
                        await this._assignPrivilegeToProcess(
                            sAppId,
                            sViewId,
                            sProcessId,
                            oPrivilege.PRIVILEGIEID
                        );
                        MessageBox.success(
                            `Privilegio "${oPrivilege.PRIVILEGIEID}" asignado.`
                        );

                        // Actualizamos el mapa local
                        const oPrivilegesMap = oModel.getProperty("/privilegesMap");
                        const aCurrentPrivileges = oPrivilegesMap[sProcessId] || [];
                        aCurrentPrivileges.push({
                            PRIVILEGIEID: oPrivilege.PRIVILEGIEID,
                            Descripcion: oPrivilege.Descripcion,
                        });
                        oModel.setProperty(
                            `/privilegesMap/${sProcessId}`,
                            aCurrentPrivileges
                        );
                    } else {
                        // DESASIGNAR
                        await this._unassignPrivilegeFromProcess(
                            sAppId,
                            sViewId,
                            sProcessId,
                            oPrivilege.PRIVILEGIEID
                        );
                        MessageBox.warning(
                            `Privilegio "${oPrivilege.PRIVILEGIEID}" desasignado.`
                        );

                        // Actualizamos el mapa local
                        const oPrivilegesMap = oModel.getProperty("/privilegesMap");
                        let aCurrentPrivileges = oPrivilegesMap[sProcessId] || [];
                        aCurrentPrivileges = aCurrentPrivileges.filter(
                            (p) => p.PRIVILEGIEID !== oPrivilege.PRIVILEGIEID
                        );
                        oModel.setProperty(
                            `/privilegesMap/${sProcessId}`,
                            aCurrentPrivileges
                        );
                    }
                } catch (err) {
                    MessageBox.error("Error al actualizar la asignación: " + err.message);
                    // Revertimos el checkbox
                    oModel.setProperty(oContext.getPath() + "/isAssigned", !bSelected);
                } finally {
                    // Quitamos el spinner
                    oModel.setProperty(oContext.getPath() + "/_busy", false);
                }
            },

            /**
             * API para ASIGNAR un Privilegio (tabla 3).
             */
            _assignPrivilegeToProcess: async function (
                sAppId,
                sViewId,
                sProcessId,
                sPrivilegeId
            ) {
                const sApiRoute = `${this._sBaseUrl
                    }/application/crud?ProcessType=addPrivilege&${this._getApiParams()}`;

                // Este es el 'body' que nos pidieron
                const oBody = {
                    appId: sAppId,
                    viewId: sViewId,
                    processId: sProcessId,
                    data: {
                        privilegeId: sPrivilegeId,
                    },
                };

                const res = await fetch(sApiRoute, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(oBody),
                });

                if (!res.ok) {
                    let msg = `Error HTTP ${res.status}`;
                    try {
                        msg = (await res.json()).messageUSR || msg;
                    } catch (e) { }
                    throw new Error(msg);
                }

                const data = await res.json();
                if (!data.success) throw new Error(data.messageUSR);
                return data;
            },

            /**
             * API para DESASIGNAR un Privilegio (tabla 3).
             */
            _unassignPrivilegeFromProcess: async function (
                sAppId,
                sViewId,
                sProcessId,
                sPrivilegeId
            ) {
                // Esta es la API que confirmaste para borrar
                const sApiRoute = `${this._sBaseUrl
                    }/application/crud?ProcessType=deleteHardPrivilege&${this._getApiParams()}`;

                // Usa el mismo formato de 'body' que la de añadir
                const oBody = {
                    appId: sAppId,
                    viewId: sViewId,
                    processId: sProcessId,
                    data: {
                        privilegeId: sPrivilegeId,
                    },
                };

                const res = await fetch(sApiRoute, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(oBody),
                });

                if (!res.ok) {
                    let msg = `Error HTTP ${res.status}`;
                    try {
                        msg = (await res.json()).messageUSR || msg;
                    } catch (e) { }
                    throw new Error(msg);
                }

                const data = await res.json();
                if (!data.success) throw new Error(data.messageUSR);
                return data;
            },

            /**
             * Función central para FILTRAR y ORDENAR la tabla de Vistas.
             * Se llama desde los Select y el SearchField.
             */
            onFilterOrSortViews: function () {
                const oModel = this.getView().getModel("viewModel");
                const oTable = this.byId("viewsTable");
                const oBinding = oTable.getBinding("rows");

                // 1. Leer los valores del modelo
                const sFilterKey = oModel.getProperty("/filters/viewFilter");
                const sSortKey = oModel.getProperty("/filters/viewSort");
                const sQuery = oModel.getProperty("/search/viewQuery");

                const aFilters = [];

                // 2. Aplicar Filtro de Búsqueda (el que ya tenías)
                if (sQuery) {
                    aFilters.push(
                        new Filter({
                            filters: [
                                new Filter({
                                    path: "VIEWSID",
                                    operator: FilterOperator.Contains,
                                    value1: sQuery,
                                    caseSensitive: false,
                                }),
                                new Filter({
                                    path: "Descripcion",
                                    operator: FilterOperator.Contains,
                                    value1: sQuery,
                                    caseSensitive: false,
                                }),
                            ],
                            and: false,
                        })
                    );
                }

                // 3. Aplicar Filtro de Asignados (el nuevo)
                if (sFilterKey === "assigned") {
                    aFilters.push(new Filter("isAssigned", FilterOperator.EQ, true));
                }

                // 4. Aplicar Ordenamiento (el nuevo)
                let oSorter;
                if (sSortKey === "name") {
                    // Ordenar por Descripción (A-Z)
                    oSorter = new Sorter("Descripcion", false); // false = Ascendente
                } else {
                    // Orden "default" por ID
                    oSorter = new Sorter("VIEWSID", false);
                }

                // 5. Aplicar todo a la tabla
                oBinding.filter(aFilters);
                oBinding.sort(oSorter);
            },

            /**
             * Función central para FILTRAR y ORDENAR la tabla de Procesos.
             * Se llama desde los Select y el SearchField.
             */
            onFilterOrSortProcesses: function () {
                const oModel = this.getView().getModel("viewModel");
                const oTable = this.byId("processesTable");
                const oBinding = oTable.getBinding("rows");

                // 1. Leer los valores del modelo
                const sFilterKey = oModel.getProperty("/filters/processFilter");
                const sSortKey = oModel.getProperty("/filters/processSort");
                const sQuery = oModel.getProperty("/search/processQuery");

                const aFilters = [];

                // 2. Aplicar Filtro de Búsqueda
                if (sQuery) {
                    aFilters.push(
                        new Filter({
                            filters: [
                                new Filter({
                                    path: "PROCESSID",
                                    operator: FilterOperator.Contains,
                                    value1: sQuery,
                                    caseSensitive: false,
                                }),
                                new Filter({
                                    path: "Descripcion",
                                    operator: FilterOperator.Contains,
                                    value1: sQuery,
                                    caseSensitive: false,
                                }),
                            ],
                            and: false,
                        })
                    );
                }

                // 3. Aplicar Filtro de Asignados
                if (sFilterKey === "assigned") {
                    aFilters.push(new Filter("isAssigned", FilterOperator.EQ, true));
                }

                // 4. Aplicar Ordenamiento
                let oSorter;
                if (sSortKey === "name") {
                    // Ordenar por Descripción (A-Z)
                    oSorter = new Sorter("Descripcion", false);
                } else {
                    // Orden "default" por ID
                    oSorter = new Sorter("PROCESSID", false);
                }

                // 5. Aplicar todo a la tabla
                oBinding.filter(aFilters);
                oBinding.sort(oSorter);
            },

            //Update
            _updateMasterLabel: async function (sIdEtiqueta, oData) {
                const sIdValor =
                    sIdEtiqueta === "IdVistas" ? oData.VIEWSID : oData.PROCESSID;
                const sLoggedUser = "MIGUELLOPEZ";
                const sDBServer = "MongoDB";


                const sApiRoute = `https://api4papalotescatalogos-bmgjbvgjdhf6eafj.mexicocentral-01.azurewebsites.net/api/cat/crudLabelsValues?ProcessType=CRUD&LoggedUser=${sLoggedUser}&DBServer=${sDBServer}`;


                const oBody = {
                    operations: [
                        {
                            collection: "values",
                            action: "UPDATE",
                            payload: {
                                id: sIdValor, // El ID de la vista/proceso que vamos a actualizar
                                updates: {
                                    VALOR: sIdValor, // Mantenemos el mismo VALOR
                                    ALIAS: sIdValor, // Mantenemos el mismo ALIAS
                                    DESCRIPCION: oData.Descripcion, // La descripción nueva
                                    id: sIdValor, // Repetimos el ID
                                },
                            },
                        },
                    ],
                };

                console.log(`Updating ${sIdEtiqueta} with body:`, oBody);

                const res = await fetch(sApiRoute, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(oBody),
                });

                // Manejo de errores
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
                    throw new Error(
                        data.messageUSR || "La API de CRUD reportó un error al actualizar"
                    );
                }

                return data;
            },

            _deleteMasterLabel: async function (sIdValor) {
                const sLoggedUser = "MIGUELLOPEZ";
                const sDBServer = "MongoDB";

                // URL con los parámetros necesarios
                const sApiRoute = `https://api4papalotescatalogos-bmgjbvgjdhf6eafj.mexicocentral-01.azurewebsites.net/api/cat/crudLabelsValues?ProcessType=CRUD&LoggedUser=${sLoggedUser}&DBServer=${sDBServer}`;

                const oBody = {
                    operations: [
                        {
                            collection: "values",
                            action: "DELETE",
                            payload: {
                                id: sIdValor,
                                IDVALOR: sIdValor,
                            },
                        },
                    ],
                };

                console.log(
                    "Deleting master label with ID:",
                    sIdValor,
                    "and body:",
                    oBody
                );

                const res = await fetch(sApiRoute, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(oBody),
                });

                // Manejo de errores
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
                    throw new Error(
                        data.messageUSR || "La API de CRUD reportó un error al eliminar"
                    );
                }

                return data;
            },
        });
    }
);