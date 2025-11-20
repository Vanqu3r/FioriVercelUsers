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
                    .then((data) => { // <- quitar la 'v' aquí
                        const users = data?. // el ? es un operador de encadenamiento opcional evita errores si 'data' es null o undefined
                        value?.[0]?.data?.[0]?.dataRes || []; // Extrae el array de usuarios de la respuesta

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

                this._pUserFormDialog.then(function (oDialog) { // se agrega el Dialogo como dependiente de la vista
                    oDialog.open(); // abre el diálogo para agregar un nuevo usuario
                });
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
                this._pUserFormDialog.then(function (oDialog) {
                    oDialog.close();
                });
            },

            onSaveUser: function (oEvent) { // Validaciones antes de guardar
                // oEvent viene del Button dentro del Dialog, por eso usamos getParent() para obtener el Dialog
                var oDialog = oEvent.getSource().getParent();
                var oInput = oDialog.byId("usernameInput"); // Obtener el input del nombre de usuario
                var sValue = oInput.getValue() || ""; // Obtener el valor del input
                var bValid = /^[A-Za-z]+$/.test(sValue); // Validar que solo contenga letras A-Z / a-z
        
                if (!bValid) {
                    oInput.setValueState("Error");
                    oInput.setValueStateText("El nombre solo puede contener letras A–Z / a–z");
                    return; // prevenir guardado
                }
        
                var oEmailInput = oDialog.byId("emailInput"); // Obtener el input del mail
                var sEmail = oEmailInput ? (oEmailInput.getValue() || "") : "";
                var bEmailValid = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(sEmail);
                if (!bEmailValid) {
                    if (oEmailInput) {
                        oEmailInput.setValueState("Error");
                        oEmailInput.setValueStateText("Introduce un correo válido (ej: usuario@dominio.com)");
                    }
                    return; // prevenir guardado
                }
                const bIsEditMode = this.getView() // verifica si está en modo edición o creación
                    .getModel("viewModel")
                    .getProperty("/isEditMode");
        
                if (bIsEditMode) {
                    this._updateUser();
                } else {
                    this._createUser();
                }
            },

            _createUser: function () {
                const oNewUserData = this.getView().getModel("formModel").getData(); // Obtener datos del nuevo usuario desde el modelo del formulario

                if (
                    !oNewUserData.USERID ||
                    !oNewUserData.USERNAME ||
                    !oNewUserData.EMAIL
                ) {
                    MessageBox.error("Por favor, completa todos los campos requeridos.");
                    return;
                }

                try {
                    oNewUserData.COMPANYID = parseInt(oNewUserData.COMPANYID, 10); // Convertir IDs a enteros. El 10 es la base decimal
                    oNewUserData.CEDIID = parseInt(oNewUserData.CEDIID, 10);
                    oNewUserData.EMPLOYEEID = parseInt(oNewUserData.EMPLOYEEID, 10);
                } catch (e) {
                    MessageBox.error("Por favor, introduce números válidos para IDs.");
                    return;
                }

                const oFinalPayload = { usuario: oNewUserData }; 
                const sUrl =
                    "http://localhost:3333/api/users/crud?ProcessType=postUsuario&DBServer=MongoDB&LoggedUser=AGUIZARE";

                fetch(sUrl, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify(oFinalPayload),
                })
                    .then((response) => {
                        if (!response.ok) {
                            return response.json().then((errorData) => {
                                throw new Error(
                                    errorData.message || "Error del servidor: " + response.status
                                );
                            });
                        }
                        return response.json();
                    })
                    .then((data) => {
                        MessageToast.show("Usuario agregado correctamente.");

                        this._loadUsersFromAPI();

                        this.onCancelForm();
                    })
                    .catch((error) => {
                        console.error("Error al guardar usuario:", error);
                        MessageBox.error("No se pudo crear el usuario: " + error.message);
                    })
                    .finally(() => {});
            },

            // Lógica de 'Actualizar' (NUEVA)
            _updateUser: function () {
                const oUpdatedUserData = this.getView().getModel("formModel").getData();
                delete oUpdatedUserData._id;
                delete oUpdatedUserData.REGUSER;
                delete oUpdatedUserData.MODUSER;
                delete oUpdatedUserData.ACTIVED;
                delete oUpdatedUserData.DELETED;
                delete oUpdatedUserData.REGDATE;
                delete oUpdatedUserData.REGTIME;
                delete oUpdatedUserData.MODDATE;
                delete oUpdatedUserData.MODTIME;
                delete oUpdatedUserData.__v;

                console.log(oUpdatedUserData);
                const oFinalPayload = { usuario: oUpdatedUserData };

                const sUrl =
                    "http://localhost:3333/api/users/crud?ProcessType=updateOne&DBServer=MongoDB&LoggedUser=AGUIZARE";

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
                        this._loadUsersFromAPI(); // Refrescar la tabla
                        this.getView()
                            .getModel("viewModel")
                            .setProperty("/selectedUser", null); // Limpiar selección
                        this.onCancelForm(); // Cerrar el diálogo
                    })
                    .catch((error) => {
                        console.error("Error al actualizar usuario:", error);
                        MessageBox.error(
                            "No se pudo actualizar el usuario: " + error.message
                        );
                    });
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

            onEmailLiveChange: function (oEvent) {
                var sValue = oEvent.getParameter("value") || "";
                var oInput = oEvent.getSource();
                var bValid = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(sValue);
                oInput.setValueState(bValid || sValue.length === 0 ? "None" : "Error");
                oInput.setValueStateText(bValid || sValue.length === 0 ? "" : "Introduce un correo válido (ej: usuario@dominio.com)");
            },

            // Live-change: teléfono (solo dígitos y opcional '+' al inicio, 3-12 dígitos)
            onPhoneLiveChange: function (oEvent) {
                var sValue = oEvent.getParameter("value") || "";
                var oInput = oEvent.getSource();
                // Permite vacío; si hay valor, debe ser opcional '+' seguido de 3 a 12 dígitos
                var bValid = sValue.length === 0 || /^\+?\d{3,12}$/.test(sValue);
                oInput.setValueState(bValid ? "None" : "Error");
                oInput.setValueStateText(bValid ? "" : "Sólo números (3-12 dígitos) y opcional '+' al inicio");
            },

            // Live-change: extensión (solo dígitos, 1-8 dígitos)
            onExtensionLiveChange: function (oEvent) {
                var sValue = oEvent.getParameter("value") || "";
                var oInput = oEvent.getSource();
                // Permite vacío; si hay valor, debe ser 1 a 8 dígitos
                var bValid = sValue.length === 0 || /^\d{1,8}$/.test(sValue);
                oInput.setValueState(bValid ? "None" : "Error");
                oInput.setValueStateText(bValid ? "" : "La extensión sólo puede contener 1-8 dígitos");
            },

            // Helper de validación para teléfono/extension; devuelve true si ok
            _validatePhoneAndExtension: function () {
                var oForm = this.getView().getModel("formModel");
                var sPhone = (oForm.getProperty("/PHONENUMBER") || "").toString();
                var sExt = (oForm.getProperty("/EXTENSION") || "").toString();
                var rePhone = /^\+?\d{3,12}$/;
                var reExt = /^\d{1,8}$/;

                var bPhoneOk = sPhone.length === 0 || rePhone.test(sPhone);
                var bExtOk = sExt.length === 0 || reExt.test(sExt);

                // Marcar inputs en el dialog si existe
                if (this._oUserFormDialog) {
                    var oPhoneInput = this._oUserFormDialog.byId("phoneInput");
                    var oExtInput = this._oUserFormDialog.byId("extensionInput");
                    if (oPhoneInput) {
                        oPhoneInput.setValueState(bPhoneOk ? "None" : "Error");
                        oPhoneInput.setValueStateText(bPhoneOk ? "" : "Sólo números (3-12 dígitos) y opcional '+' al inicio");
                    }
                    if (oExtInput) {
                        oExtInput.setValueState(bExtOk ? "None" : "Error");
                        oExtInput.setValueStateText(bExtOk ? "" : "La extensión sólo puede contener 1-8 dígitos");
                    }
                }

                if (!bPhoneOk || !bExtOk) {
                    var sMsg = !bPhoneOk
                        ? "Teléfono inválido. Debe contener entre 3 y 12 dígitos (opcional '+' al inicio)."
                        : "Extensión inválida. Debe contener entre 1 y 8 dígitos.";
                    MessageBox.error(sMsg + " Corrige los campos antes de guardar.");
                    return false;
                }
                return true;
            },

            // Live-change: nombre de usuario (solo A-Z / a-z y espacios)
            onUsernameLiveChange: function (oEvent) {
                var sValue = oEvent.getParameter("value") || "";
                var oInput = oEvent.getSource();
                // Durante la edición permitimos letras y espacios
                var bValid = sValue.length === 0 || /^[A-Za-z ]*$/.test(sValue);
                oInput.setValueState(bValid ? "None" : "Error");
                oInput.setValueStateText(bValid ? "" : "Sólo letras y espacios (sin números ni caracteres especiales)");
            },

            // Valida el nombre antes de crear/actualizar; muestra estado en el input del fragment
            _validateUsername: function () {
                var sName = (this.getView().getModel("formModel").getProperty("/USERNAME") || "").toString().trim();
                // Requiere al menos una palabra de letras; permite varias palabras separadas por un único espacio
                var re = /^[A-Za-z]+(?: [A-Za-z]+)*$/;
                var bOk = sName.length > 0 && re.test(sName);

                if (this._oUserFormDialog) {
                    var oNameInput = this._oUserFormDialog.byId("usernameInput");
                    if (oNameInput) {
                        oNameInput.setValueState(bOk ? "None" : "Error");
                        oNameInput.setValueStateText(bOk ? "" : "El campo Empleado es obligatorio y solo puede contener letras y espacios");
                    }
                }

                if (!bOk) {
                    MessageBox.error("Empleado inválido. El campo es obligatorio y solo puede contener letras (A–Z / a–z) y espacios.");
                }
                return bOk;
            },
        });
    }
);
