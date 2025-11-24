sap.ui.define(
    [
        "sap/ui/core/mvc/Controller", //    Controlador base
        "sap/ui/model/json/JSONModel", // Modelo JSON
        "sap/m/MessageToast", //   Mensajes emergentes
        "sap/m/MessageBox", //   Cuadros de diálogo
        "sap/ui/core/Fragment", //   Fragmentos UI5
        "sap/ui/model/Filter", //   Filtros para búsqueda
        "sap/ui/model/FilterOperator", // Operadores de filtro
        "sap/ui/core/UIComponent", // Componente UI5 para routing
    ],
    function (Controller, JSONModel, MessageToast, MessageBox, Fragment, Filter, FilterOperator, UIComponent) {
        "use strict";

        return Controller.extend("com.my.users.controller.Users", { // Nombre completo del controlador
            //Esquema del JSON para un nuevo usuario
            // dicho esqueña tiene propiedades y valores por defecto
            // más adelante se usa para resetear el formulario
            _getBlankUser: function () { // _GETBLANKUSER es un método privado que devuelve los valores por defecto de un nuevo usuario
                return {
                    USERID: "",
                    USERNAME: "",
                    COMPANYID: 1000,
                    CEDIID: 2001,
                    EMPLOYEEID: null,
                    EMAIL: "",
                    ALIAS: "",
                    PHONENUMBER: "",
                    EXTENSION: "",
                };
            },
            // Método de inicialización del controlador
            // el controlador sirve para manejar la lógica de la vista Users.view.xml
            // aquí se configuran los modelos y se cargan los datos iniciales
            // onInit es un método estándar llamado al crear la vista 
            onInit: function () {
                // Crear modelo vacío
                // la constante oModel es local a onInit pero luego se asigna a la vista y sirve para manipular los datos de usuarios
                const oModel = new JSONModel({ // (nomenclatura en SAPUI5 para objetos).
                    users: [], // en este array se cargarán los usuarios desde la API
                });
                this.getView(). //obtiene la vista a la que pertenece este controlador
                setModel(oModel, "usersModel"); // asigna el modelo a la vista con nombre "usersModel"
                
                // Modelo para estado de la vista (selección, modo edición)
                const oViewModel = new JSONModel({
                    selectedUser: null,
                    isEditMode: false,
                });
                this.getView().setModel(oViewModel, "viewModel");
                // Cargar datos desde la API
                this._loadUsersFromAPI();
                //crear el modelo con los datos
                
                // Modelo para el formulario de usuario (agregar/editar)
                const oFormModel = new JSONModel(this._getBlankUser()); // inicializa con datos en blanco
                this.getView().setModel(oFormModel, "formModel"); // asigna el modelo a la vista con nombre "formModel"
            },
            
            // Función estándar para obtener el router. El router maneja la navegación entre vistas
            getRouter: function () {
                return UIComponent.getRouterFor(this);
            },

            _loadUsersFromAPI: function () {
                const oModel = this.getView().getModel("usersModel"); // Obtener el modelo de usuarios y asignarlo a oModel. oModel sirve para manipular los datos de usuarios
                const sUrl = // URL de la API para obtener todos los usuarios
                    "http://localhost:3333/api/users/crud?ProcessType=getAll&DBServer=MongoDB&LoggedUser=AGUIZARE";

                const requestBody = { // Cuerpo de la solicitud (vacío en este caso)
                    usuario: {},
                };

                fetch(sUrl, { // Realiza la solicitud fetch a la URL. Fetch es una API web para hacer solicitudes HTTP
                    method: "POST",  // El método POST se usa para enviar datos al servidor, en este caso para obtener datos de usuarios
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify(requestBody),
                })
                    .then((response) => {
                        if (!response.ok) {
                            throw new Error("Error HTTP: " + response.status);
                        }
                        return response.json();
                    })
                    .then((data) => {
                        const users = data?.value?.[0]?.data?.[0]?.dataRes || []; // Extrae el array de usuarios de la respuesta

                        if (!Array.isArray(users) || users.length === 0) { /// si el arreglo no es válido o está vacío
                            MessageToast.show("No se encontraron usuarios."); //MessageToeast muestra un mensaje emergente
                            oModel.setProperty("/users", []); // establece el array de usuarios en vacío en el modelo
                            return;
                        }

                        oModel.setProperty("/users", users);

                        MessageToast.show("Usuarios cargados correctamente.");
                    })
                    .catch((error) => {
                        console.error("Error al obtener usuarios:", error);
                        MessageBox.error(
                            "No se pudieron cargar los usuarios desde la API."
                        );
                    });
            },

            onRefresh: function () {
                this._loadUsersFromAPI(); // Recarga los usuarios desde la API
            },

            onAddUser: function () {
                var oView = this.getView(); // Obtiene la vista actual y lo asigna a oView. oView sirve para manipular la vista actual

                this.getView().getModel("viewModel").setProperty("/isEditMode", false); // La propiedad de edición es falsa al agregar un nuevo usuario

                this.getView().getModel("formModel").setData(this._getBlankUser()); // Resetea el modelo del formulario a valores en blanco

                if (!this._pUserFormDialog) { // Si el diálogo no está cargado, lo carga
                    this._pUserFormDialog = Fragment.load({
                        id: oView.getId(),
                        name: "com.my.users.fragment.AddUserDialog",
                        type: "XML",
                        controller: this,
                    }).then(function (oDialog) {
                        oView.addDependent(oDialog);
                        this._oUserFormDialog = oDialog;
                        return oDialog;
                    }.bind(this));
                }
                this._pUserFormDialog.then(function (oDialog) {
                    this._oUserFormDialog = oDialog;
                    oDialog.open();
                }.bind(this));
            },

            onEditUser: function () {
                var oView = this.getView();  // Obtiene la vista actual y lo asigna a oView. oView sirve para manipular la vista actual
                const oSelectedUser = this.getView() //obtiene el usuario seleccionado del modelo de vista
                    .getModel("viewModel")
                    .getProperty("/selectedUser");

                this.getView().getModel("viewModel").setProperty("/isEditMode", true);

                this.getView()
                    .getModel("formModel")
                    .setData(JSON.parse(JSON.stringify(oSelectedUser)));

                if (!this._pUserFormDialog) { //sino existe el dialogo para agregar a un nuevo usuario, en este caso editar, lo carga
                    this._pUserFormDialog = Fragment.load({
                        id: oView.getId(),
                        name: "com.my.users.fragment.AddUserDialog",
                        type: "XML",
                        controller: this,
                    }).then(function (oDialog) {
                        oView.addDependent(oDialog);
                        // Guardar la instancia para acceder a los inputs del fragment
                        this._oUserFormDialog = oDialog;
                        return oDialog;
                    }.bind(this));
                }
                this._pUserFormDialog.then(function (oDialog) {
                    oDialog.open();
                });
            },

            onCancelForm: function () {
                if (this._oUserFormDialog) {
                    this._oUserFormDialog.close();
                }
            },

            onSaveUser: function () {
                var oNameInput = this.byId("usernameInput");
                var oEmailInput = this.byId("emailInput");

                var sName = oNameInput ? (oNameInput.getValue() || "").trim() : "";
                var sEmail = oEmailInput ? (oEmailInput.getValue() || "").trim() : "";

                var bNameOk = /^[A-Za-zÁÉÍÓÚÜÑÇáéíóúüñç]+(?: [A-Za-zÁÉÍÓÚÜÑÇáéíóúüñç]+)*$/.test(sName);
                if (!bNameOk) {
                    if (oNameInput) {
                        oNameInput.setValueState("Error");
                        oNameInput.setValueStateText("Sólo letras y espacios (ej: Roberto Velazquez)");
                    }
                    MessageBox.error("Empleado inválido. Corrige antes de guardar.");
                    return;
                }

                var bEmailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(sEmail);
                if (!bEmailOk) {
                    if (oEmailInput) {
                        oEmailInput.setValueState("Error");
                        oEmailInput.setValueStateText("Introduce un correo válido (ej: usuario@dominio.com)");
                    }
                    MessageBox.error("Correo inválido. Corrige antes de guardar.");
                    return;
                }

                var bIsEditMode = this.getView().getModel("viewModel").getProperty("/isEditMode");
                if (bIsEditMode) {
                    this._updateUser();
                } else {
                    this._createUser();
                }
            },

            // Genera un USERID legible y único: slug del nombre + sufijo con timestamp
            _generateUserId: function (sUsername) {
                var s = (sUsername || "").toString().trim().toLowerCase();
                // mantener sólo letras y espacios, convertir espacios a guiones
                var slug = s.replace(/[^a-z\s]/g, "").replace(/\s+/g, "-").replace(/^-+|-+$/g, "");
                if (!slug) {
                    slug = "user";
                }
                // sufijo corto con timestamp para evitar colisiones (6 dígitos)
                var suf = (Date.now() % 1000000).toString().padStart(6, "0");
                return slug + "-" + suf;
            },

            // Live validation: Nombre (solo letras y espacios). Ej: "Roberto Velazquez"
            onUsernameLiveChange: function (oEvent) {
                var sValue = (oEvent && oEvent.getParameter) ? (oEvent.getParameter("value") || "") : "";
                var oInput = oEvent.getSource();
                // Permite vacío mientras se escribe; si hay valor, debe ser solo letras/accentos y espacios
                var reName = /^[A-Za-zÁÉÍÓÚÜÑÇáéíóúüñç]+(?: [A-Za-zÁÉÍÓÚÜÑÇáéíóúüñç]+)*$/;
                var bValid = sValue.length === 0 || reName.test(sValue.trim());
                if (oInput && oInput.setValueState) {
                    oInput.setValueState(bValid ? "None" : "Error");
                    oInput.setValueStateText(bValid ? "" : "Sólo letras y espacios (ej: Roberto Velazquez)");
                }
                this.getView().getModel("formModel").setProperty("/USERNAME", sValue);
            },

            // Live validation: Email (ej: usuario@dominio.com)
            onEmailLiveChange: function (oEvent) {
                var sValue = (oEvent && oEvent.getParameter) ? (oEvent.getParameter("value") || "") : "";
                var oInput = oEvent.getSource();
                var re = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
                var bValid = sValue.length === 0 || re.test(sValue.trim());
                if (oInput && oInput.setValueState) {
                    oInput.setValueState(bValid ? "None" : "Error");
                    oInput.setValueStateText(bValid ? "" : "Introduce un correo válido (ej: usuario@dominio.com)");
                }
                this.getView().getModel("formModel").setProperty("/EMAIL", sValue);
            },

            // Live validation: Teléfono (solo dígitos, 3-10 caracteres)
           onPhoneLiveChange: function (oEvent) {
                var sValue = (oEvent && oEvent.getParameter) ? (oEvent.getParameter("value") || "") : "";
                var oInput = oEvent.getSource();
                var re = /^\d{3,10}$/;
                var bValid = sValue.length === 0 || re.test(sValue.trim());
                if (oInput && oInput.setValueState) {
                    oInput.setValueState(bValid ? "None" : "Error");
                    oInput.setValueStateText(bValid ? "" : "Teléfono inválido. Solo 3-10 dígitos numéricos");
                }
                this.getView().getModel("formModel").setProperty("/PHONENUMBER", sValue);
            },

            // Live validation: Extensión (solo dígitos, 1-6)
            onExtensionLiveChange: function (oEvent) {
                var sValue = (oEvent && oEvent.getParameter) ? (oEvent.getParameter("value") || "") : "";
                var oInput = oEvent.getSource();
                var re = /^\d{1,6}$/;
                var bValid = sValue.length === 0 || re.test(sValue.trim());
                if (oInput && oInput.setValueState) {
                    oInput.setValueState(bValid ? "None" : "Error");
                    oInput.setValueStateText(bValid ? "" : "Extensión inválida. Solo 1-6 dígitos numéricos");
                }
                this.getView().getModel("formModel").setProperty("/EXTENSION", sValue);
            },

            // Validaciones finales antes de crear/actualizar
            _validateUsername: function () {
                var s = (this.getView().getModel("formModel").getProperty("/USERNAME") || "").toString().trim();
                var re = /^[A-Za-zÁÉÍÓÚÜÑÇáéíóúüñç]+(?: [A-Za-zÁÉÍÓÚÜÑÇáéíóúüñç]+)*$/;
                var ok = s.length > 0 && re.test(s);
                var oInput = this.byId && this.byId("usernameInput");
                if (oInput) {
                    oInput.setValueState(ok ? "None" : "Error");
                    oInput.setValueStateText(ok ? "" : "Empleado obligatorio. Sólo letras y espacios");
                }
                if (!ok) MessageBox.error("Empleado inválido. Solo letras y espacios (ej: Roberto Velazquez).");
                return ok;
            },

            _validateEmail: function () {
                var s = (this.getView().getModel("formModel").getProperty("/EMAIL") || "").toString().trim();
                var re = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
                var ok = s.length > 0 && re.test(s);
                var oInput = this.byId && this.byId("emailInput");
                if (oInput) {
                    oInput.setValueState(ok ? "None" : "Error");
                    oInput.setValueStateText(ok ? "" : "Correo obligatorio. Formato: usuario@dominio.com");
                }
                if (!ok) MessageBox.error("Correo inválido. Introduce un correo con formato usuario@dominio.com.");
                return ok;
            },
            _validatePhoneAndExtension: function () {
                var oForm = this.getView().getModel("formModel");
                var sPhone = (oForm.getProperty("/PHONENUMBER") || "").toString().trim();
                var sExt = (oForm.getProperty("/EXTENSION") || "").toString().trim();
                var rePhone = /^\d{3,10}$/;
                var reExt = /^\d{1,6}$/;
                var okPhone = sPhone.length === 0 || rePhone.test(sPhone);
                var okExt = sExt.length === 0 || reExt.test(sExt);
                var oPhone = this.byId && this.byId("phoneInput");
                var oExt = this.byId && this.byId("extensionInput");
                if (oPhone) {
                    oPhone.setValueState(okPhone ? "None" : "Error");
                    oPhone.setValueStateText(okPhone ? "" : "Teléfono inválido. Solo 3-10 dígitos numéricos");
                }
                if (oExt) {
                    oExt.setValueState(okExt ? "None" : "Error");
                    oExt.setValueStateText(okExt ? "" : "Extensión inválida. Solo 1-6 dígitos numéricos");
                }
                if (!okPhone || !okExt) {
                    var msg = !okPhone ? "Teléfono inválido. Debe tener entre 3 y 10 dígitos." : "Extensión inválida. Debe tener entre 1 y 6 dígitos.";
                    MessageBox.error(msg + " Corrige antes de guardar.");
                    return false;
                }
                return true;
            },

            _createUser: function () {
                // Validaciones finales
                if (!this._validateUsername()) { return; }
                if (!this._validateEmail()) { return; }
                if (!this._validatePhoneAndExtension()) { return; }
                var oNewUserData = this.getView().getModel("formModel").getData(); // <-- Usa 'formModel'

                // Asignar USERID automático si no existe (o si estamos en creación)
                if (!oNewUserData.USERID) {
                    oNewUserData.USERID = this._generateUserId(oNewUserData.USERNAME);
                }

                // Comprobar unicidad en BD antes de crear (opcional)
                var sUserName = (oNewUserData.USERNAME || "").toString().trim();
                return this._checkUsernameExists(sUserName, oNewUserData.USERID).then(function (bExists) {
                    if (bExists) {
                        MessageBox.error("El nombre de usuario ya existe en la base de datos.");
                        return;
                    }

                    // continuar con el flujo original de creación
                    try {
                        oNewUserData.COMPANYID = parseInt(oNewUserData.COMPANYID, 10);
                        oNewUserData.CEDIID = parseInt(oNewUserData.CEDIID, 10);
                        oNewUserData.EMPLOYEEID = parseInt(oNewUserData.EMPLOYEEID, 10);
                    } catch (e) {
                        MessageBox.error("Por favor, introduce números válidos para IDs.");
                        return;
                    }

                    var oFinalPayload = { usuario: oNewUserData };
                    var sUrl = "http://localhost:3333/api/users/crud?ProcessType=postUsuario&DBServer=MongoDB&LoggedUser=AGUIZARE";

                    return fetch(sUrl, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(oFinalPayload),
                    })
                        .then(function (response) {
                            if (!response.ok) {
                                return response.json().then(function (errorData) {
                                    throw new Error(errorData.message || "Error del servidor: " + response.status);
                                });
                            }
                            return response.json();
                        })
                        .then(function (data) {
                            MessageToast.show("Usuario agregado correctamente.");
                            this._loadUsersFromAPI();
                            this.onCancelForm();
                        }.bind(this))
                        .catch(function (error) {
                            console.error("Error al guardar usuario:", error);
                            MessageBox.error("No se pudo crear el usuario: " + error.message);
                        });
                }.bind(this));
            },

            // Lógica de 'Actualizar' (NUEVA)
            _updateUser: function () {
            // 1. Obtenemos los datos y hacemos una COPIA PROFUNDA para no afectar la vista
            const oModelData = this.getView().getModel("formModel").getData();
            const oUpdatedUserData = JSON.parse(JSON.stringify(oModelData));

            // 2. Borramos campos de cabecera que no queremos enviar (Lógica de Negocio)
            delete oUpdatedUserData.REGUSER;
            delete oUpdatedUserData.MODUSER;
            delete oUpdatedUserData.ACTIVED;
            delete oUpdatedUserData.DELETED;
            delete oUpdatedUserData.REGDATE;
            delete oUpdatedUserData.REGTIME;
            delete oUpdatedUserData.MODDATE;
            delete oUpdatedUserData.MODTIME;

            // 3. LIMPIEZA TÉCNICA (Aquí llamamos a la función nueva del PASO 1)
            // Esto borrará _id y __v del usuario, de sus roles, de sus procesos, etc.
            this._deepClean(oUpdatedUserData);

            // 4. Formateo de Fecha (Igual que antes)
            if (oUpdatedUserData.BIRTHDATE) {
                let sFecha = oUpdatedUserData.BIRTHDATE;
                // Validación extra por si viene como objeto
                if (typeof sFecha !== 'string') {
                    try {
                        sFecha = new Date(sFecha).toISOString();
                    } catch (e) {
                        console.error("Error convirtiendo fecha:", e);
                    }
                }
                // Cortamos la fecha
                if (sFecha && sFecha.includes("T")) {
                    oUpdatedUserData.BIRTHDATE = sFecha.split("T")[0];
                }
            }

            console.log("Payload FINAL (Super Limpio):", oUpdatedUserData);

            // 5. Empaquetado y envío
            const oFinalPayload = { usuario: oUpdatedUserData };

            const sUrl = "http://localhost:3333/api/users/crud?ProcessType=updateOne&DBServer=MongoDB&LoggedUser=AGUIZARE";

            fetch(sUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(oFinalPayload),
            })
            .then((response) => {
                if (!response.ok) {
                    return response.json().then((err) => {
                        throw new Error(err.message || "Error del servidor");
                    });
                }
                return response.json();
            })
            .then((data) => {
                MessageToast.show("Usuario actualizado correctamente.");
                this._loadUsersFromAPI(); 
                this.getView().getModel("viewModel").setProperty("/selectedUser", null);
                this.onCancelForm(); 
            })
            .catch((error) => {
                console.error("Error al actualizar usuario:", error);
                MessageBox.error("No se pudo actualizar el usuario: " + error.message);
            });
        },

            _deepClean: function (obj) {
            if (obj !== null && typeof obj === "object") {
                // Si es un objeto (y no un array), borramos las propiedades prohibidas
                if (!Array.isArray(obj)) {
                    delete obj._id;
                    delete obj.__v;
                }

                // Recorremos sus hijos para limpiarlos también (Recursividad)
                Object.keys(obj).forEach((key) => {
                    const value = obj[key];
                    if (typeof value === "object" && value !== null) {
                        this._deepClean(value);
                    }
                });
            }
            return obj;
        },

            //Barra de busqueda
            onSearch: function (oEvent) {
                // BRIT: Obtener el texto ingresado (liveChange usa newValue, Search usa query)
                var sQuery =
                    oEvent.getParameter("query") ||
                    oEvent.getParameter("newValue") ||
                    oEvent.getParameter("value") ||
                    "";

                sQuery = (sQuery || "").toString().trim();

                // BRIT: Obtener el campo/columna seleccionado en el ComboBox
                var sField = this.byId("searchFieldSelect") && this.byId("searchFieldSelect").getSelectedKey();
                if (!sField) {
                    // Si no hay campo seleccionado, no filtrar
                    return;
                }

                var oTable = this.byId("usersTable");
                if (!oTable) {
                    return;
                }
                var oBinding = oTable.getBinding("items");
                if (!oBinding) {
                    return;
                }

                // Si la búsqueda está vacía => quitar filtros
                if (!sQuery) {
                    oBinding.filter([]);
                    return;
                }

                // BRIT: Normalizar query para comparaciones
                var sLower = sQuery.toLowerCase();

                // BRIT: Manejo especial para campos booleanos (ACTIVED)
                if (sField === "ACTIVED") {
                    var bValue;
                    if (sLower.indexOf("act") !== -1 || sLower === "true") {
                        bValue = true;
                    } else if (sLower.indexOf("inact") !== -1 || sLower === "false") {
                        bValue = false;
                    } else {
                        // Si no se identifica, no aplicamos filtro para ACTIVED
                        oBinding.filter([]);
                        return;
                    }
                    var oFilterBool = new Filter({
                        path: sField,
                        operator: FilterOperator.EQ,
                        value1: bValue,
                    });
                    oBinding.filter([oFilterBool]);
                    return;
                }

                // BRIT: Filtro 'contains' para encontrar en inicio/medio/final (case-insensitive)
                //       UI5 FilterOperator.Contains hace match de substrings en la propiedad
                var oFilter = new Filter({
                    path: sField,
                    operator: FilterOperator.Contains,
                    value1: sQuery,
                });

                oBinding.filter([oFilter]);
            },

            //Boton de información.
            onShowDetails: function () {
    const oSelectedUser = this.getView()
        .getModel("viewModel")
        .getProperty("/selectedUser");

    // El botón ya está deshabilitado si no hay usuario, pero verificamos.
    if (oSelectedUser && oSelectedUser.USERID) {
        // Llama a la función de navegación, usando el ID del usuario seleccionado
        this.onNavToProfile(oSelectedUser.USERID);
    } else {
        sap.m.MessageToast.show("Por favor, selecciona un usuario para ver detalles.");
    }
},

            //  objeto 'usuario' de la fila seleccionada
            onRowSelect: function (oEvent) {
    const bSelected = oEvent.getParameter("selected"); 
    const oListItem = oEvent.getParameter("listItem");
    const oContext = oListItem.getBindingContext("usersModel");
    const oViewModel = this.getView().getModel("viewModel");

    if (bSelected) {
        const oSelectedUser = oContext.getObject();
        
        // 1. Guardar el usuario seleccionado en el viewModel
        // Esto automáticamente habilita los botones 'Detalles', 'Editar' y 'Eliminar'
        oViewModel.setProperty("/selectedUser", oSelectedUser); 
    } else {
         // Si se deselecciona, limpia el selectedUser para desactivar los botones
         oViewModel.setProperty("/selectedUser", null);
    }
    
},
            
            // Lógica de navegación al perfil con verificación de router
            onNavToProfile: function(sUserId) {
                const oRouter = this.getRouter();
                
                if (!oRouter) {
                    // Si el router no existe, muestra un mensaje y termina la ejecución
                    MessageBox.error("Error de configuración: El Router de la aplicación no está disponible. Asegúrate de que el manifest.json y el componente estén configurados correctamente.");
                    return;
                }

                if (sUserId) {
                    // Navega a la ruta 'profile' pasando el USERID como argumento
                    oRouter.navTo("profile", {
                        userId: sUserId
                    });
                } else {
                    MessageToast.show("ID de usuario no disponible para navegación.");
                }
            },

            //Logica de delete
            onDeleteUser: function () {
                const oSelectedUser = this.getView()
                    .getModel("viewModel")
                    .getProperty("/selectedUser");

                // Verificación
                if (!oSelectedUser) {
                    MessageToast.show("Por favor, selecciona un usuario para eliminar.");
                    return;
                }

                // Guardamos el usuario a eliminar en un modelo para que el fragmento lo lea

                if (!this.getView().getModel("UserModelDelete")) {
                    this.getView().setModel(new JSONModel(), "UserModelDelete");
                }
                this.getView().getModel("UserModelDelete").setData(oSelectedUser);

                // Cargar y abrir el diálogo de confirmación
                var oView = this.getView();
                if (!this._pDeleteUserDialog) {
                    this._pDeleteUserDialog = Fragment.load({
                        name: "com.my.users.fragment.DeleteUserDialog",
                        type: "XML",
                        controller: this,
                    }).then(function (oDialog) {
                        oView.addDependent(oDialog);
                        return oDialog;
                    });
                }
                this._pDeleteUserDialog.then((oDialog) => oDialog.open());
            },

            onCancelDeleteUser: function () {
                this._pDeleteUserDialog.then((oDialog) => oDialog.close());
            },

            onConfirmDelete: function () {
                const oUserToDelete = this.getView()
                    .getModel("UserModelDelete")
                    .getData();
                const sUrl =
                    "http://localhost:3333/api/users/crud?ProcessType=deleteUsuario&DBServer=MongoDB&LoggedUser=AGUIZARE"; // 🔹 URL de borrado

                const oFinalPayload = {
                    usuario: {
                        USERID: oUserToDelete.USERID,
                    },
                };

                fetch(sUrl, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(oFinalPayload),
                })
                    .then((response) => {
                        if (!response.ok) {
                            throw new Error("Error al eliminar el usuario");
                        }
                        return response.json();
                    })
                    .then((data) => {
                        MessageToast.show("Usuario eliminado correctamente.");
                        this._loadUsersFromAPI(); // Refrescar la tabla
                        this.getView()
                            .getModel("viewModel")
                            .setProperty("/selectedUser", null); // Limpiar selección
                        this.onCancelDeleteUser(); // Cerrar el diálogo
                    })
                    .catch((error) => {
                        MessageBox.error("Error: " + error.message);
                    })
                    .finally(() => {});
            },

            _checkUsernameExists: function (sUsername, sExcludedUserId) {
                if (!sUsername) {
                    return Promise.resolve(false);
                }

                // Normaliza para comparación case-insensitive
                var sTarget = sUsername.trim().toLowerCase();

                // 1) Revisar primero el modelo local (ahorra llamada si ya tienes los datos)
                var aLocalUsers =
                    (this.getView().getModel("usersModel") &&
                        this.getView().getModel("usersModel").getProperty("/users")) || [];
                var bFoundLocal = aLocalUsers.some(function (u) {
                    if (!u || !u.USERNAME) {
                        return false;
                    }
                    var sameName = u.USERNAME.trim().toLowerCase() === sTarget;
                    var isSameRecord = sExcludedUserId && u.USERID === sExcludedUserId;
                    return sameName && !isSameRecord;
                });
                if (bFoundLocal) {
                    return Promise.resolve(true);
                }

                // 2) Si prefieres consultar al backend para doble chequeo
                var sUrl =
                    "http://localhost:3333/api/users/crud?ProcessType=getAll&DBServer=MongoDB&LoggedUser=AGUIZARE";
                return fetch(sUrl, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ usuario: {} }),
                })
                    .then(function (response) {
                        if (!response.ok) {
                            throw new Error("HTTP " + response.status);
                        }
                        return response.json();
                    })
                    .then(function (data) {
                        var aUsers = data?.value?.[0]?.data?.[0]?.dataRes || [];
                        return aUsers.some(function (u) {
                            if (!u || !u.USERNAME) {
                                return false;
                            }
                            var sameName = u.USERNAME.trim().toLowerCase() === sTarget;
                            var isSameRecord = sExcludedUserId && u.USERID === sExcludedUserId;
                            return sameName && !isSameRecord;
                        });
                    })
                    .catch(function (err) {
                        console.error("_checkUsernameExists error:", err);
                        return false; // no bloquear por fallo de red
                    });
            },
        });
    }
);