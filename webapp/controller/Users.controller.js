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
                    _id: null,
                    USERID: "",
                    ORIGINAL_USERID: "",
                    USERNAME: "",
                    BIRTHDATE: "",
                    COMPANYID: "",
                    CEDIID: "",
                    EMPLOYEEID: null,
                    EMAIL: "",
                    ALIAS: "",
                    PHONENUMBER: "",
                    EXTENSION: "",
                    ACTIVED: true,
                    DELETED: false,
                    DETAIL_ROW: {
                        ACTIVED: true,
                        DELETED: false,
                        DETAIL_ROW_REG: []
                    },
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

                const oCatalogModel = new JSONModel({
                    sociedades: [],
                    cedis: [],
                    hasCedis: false,
                });
                this.getView().setModel(oCatalogModel, "catalogModel");
                this._sociedadesRaw = [];
                this._loadSociedadesFromAPI();
            },
            
            // Función estándar para obtener el router. El router maneja la navegación entre vistas
            getRouter: function () {
                return UIComponent.getRouterFor(this);
            },

            _loadUsersFromAPI: function () {
                const oModel = this.getView().getModel("usersModel"); // Obtener el modelo de usuarios y asignarlo a oModel. oModel sirve para manipular los datos de usuarios
                const sUrl = // URL de la API para obtener todos los usuarios
                    "https://gadev-usuarios.onrender.com/api/users/crud?ProcessType=getAll&DBServer=MongoDB&LoggedUser=AGUIZARE";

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
                        console.log("Usuarios recibidos:", users.length);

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

            _loadSociedadesFromAPI: function () {
                const oCatalogModel = this.getView().getModel("catalogModel");
                if (!oCatalogModel) {
                    return;
                }

                const sUrl = "https://api4papalotescatalogos-bmgjbvgjdhf6eafj.mexicocentral-01.azurewebsites.net/api/cat/crudLabelsValues?ProcessType=getJerarquia&LoggedUser=MIGUELLOPEZ&DBServer=MongoDB&IDETIQUETA=SOCIEDAD";

                fetch(sUrl, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({}),
                })
                    .then((response) => {
                        if (!response.ok) {
                            throw new Error("Error HTTP: " + response.status);
                        }
                        return response.json();
                    })
                    .then((data) => {
                        const aDataRes = data?.data?.[0]?.dataRes;
                        this._sociedadesRaw = Array.isArray(aDataRes) ? aDataRes : [];
                        const aSociedades = this._sociedadesRaw.map(this._mapCatalogItem, this);
                        oCatalogModel.setProperty("/sociedades", aSociedades);

                        const oFormModel = this.getView().getModel("formModel");
                        if (oFormModel) {
                            const sCompany = oFormModel.getProperty("/COMPANYID");
                            const sCedi = oFormModel.getProperty("/CEDIID");
                            if (sCompany) {
                                this._syncFormComboboxes();
                            } else {
                                oCatalogModel.setProperty("/hasCedis", false);
                            }
                        }
                    })
                    .catch((error) => {
                        this._sociedadesRaw = [];
                        console.error("Error al cargar sociedades:", error);
                        MessageBox.error("No se pudieron cargar las sociedades. Intente más tarde.");
                    });
            },


            _mapCatalogItem: function (oEntry) {
                if (!oEntry) {
                    return {
                        key: "",
                        text: "",
                    };
                }
                var sId = oEntry.IDVALOR !== undefined && oEntry.IDVALOR !== null ? String(oEntry.IDVALOR) : "";
                var sDescription = oEntry.DESCRIPCION || oEntry.VALOR || oEntry.ALIAS || sId;
                var sText = sDescription || sId;
                if (sId && sDescription && sDescription.indexOf("(" + sId + ")") === -1) {
                    sText = sDescription + " (" + sId + ")";
                }
                return {
                    key: sId,
                    text: sText,
                };
            },

            _extractKeyFromComboInput: function (sValue) {
                if (!sValue && sValue !== 0) {
                    return "";
                }
                var sTrimmed = String(sValue).trim();
                if (!sTrimmed) {
                    return "";
                }
                var aMatch = /\(([^)]+)\)\s*$/.exec(sTrimmed);
                if (aMatch && aMatch[1]) {
                    return aMatch[1].trim();
                }
                return sTrimmed;
            },

            _setComboValueState: function (sId, sState, sText) {
                var oControl = this.byId(sId);
                if (oControl) {
                    oControl.setValueState(sState || "None");
                    oControl.setValueStateText(sText || "");
                }
            },

            _clearCediData: function () {
                const oCatalogModel = this.getView().getModel("catalogModel");
                const oFormModel = this.getView().getModel("formModel");
                if (oCatalogModel) {
                    oCatalogModel.setProperty("/cedis", []);
                    oCatalogModel.setProperty("/hasCedis", false);
                }
                if (oFormModel) {
                    oFormModel.setProperty("/CEDIID", "");
                }
            },

            _updateCedisForCompany: function (sCompanyId, sSelectedCedi) {
                const oCatalogModel = this.getView().getModel("catalogModel");
                const oFormModel = this.getView().getModel("formModel");
                if (!oCatalogModel || !oFormModel) {
                    return;
                }

                const sCompanyKey = sCompanyId ? String(sCompanyId) : "";
                const sCediKey = sSelectedCedi !== undefined && sSelectedCedi !== null ? String(sSelectedCedi) : "";
                let aCedis = [];

                if (sCompanyKey && Array.isArray(this._sociedadesRaw)) {
                    const oSociedad = this._sociedadesRaw.find(function (item) {
                        return String(item.IDVALOR) === sCompanyKey;
                    });
                    if (oSociedad && Array.isArray(oSociedad.hijos)) {
                        aCedis = oSociedad.hijos.map(this._mapCatalogItem, this);
                    }
                }

                oCatalogModel.setProperty("/cedis", aCedis);
                oCatalogModel.setProperty("/hasCedis", aCedis.length > 0);

                if (aCedis.some(function (item) { return item.key === sCediKey; })) {
                    oFormModel.setProperty("/CEDIID", sCediKey);
                } else {
                    oFormModel.setProperty("/CEDIID", "");
                }
            },

            _syncFormComboboxes: function () {
                const oFormModel = this.getView().getModel("formModel");
                if (!oFormModel) {
                    return;
                }
                const sCompanyId = oFormModel.getProperty("/COMPANYID");
                const sCediId = oFormModel.getProperty("/CEDIID");
                const sNormalizedCompany = sCompanyId !== undefined && sCompanyId !== null ? String(sCompanyId) : "";
                const sNormalizedCedi = sCediId !== undefined && sCediId !== null ? String(sCediId) : "";
                oFormModel.setProperty("/COMPANYID", sNormalizedCompany);
                oFormModel.setProperty("/CEDIID", sNormalizedCedi);
                this._updateCedisForCompany(sNormalizedCompany, sNormalizedCedi);
                if (!sNormalizedCompany) {
                    this._clearCediData();
                }
            },

            onCompanyComboChange: function (oEvent) {
                var oCombo = oEvent.getSource();
                var oFormModel = this.getView().getModel("formModel");
                if (!oCombo || !oFormModel) {
                    return;
                }

                var oSelectedItem = oEvent.getParameter("selectedItem");
                var sSelectedKey = oSelectedItem ? oSelectedItem.getKey() : oCombo.getSelectedKey();
                var sInputValue = oEvent.getParameter("newValue") || "";

                if (!sSelectedKey && sInputValue) {
                    var sGuessedKey = this._extractKeyFromComboInput(sInputValue);
                    var aItems = oCombo.getItems() || [];
                    var oMatch = aItems.find(function (oItem) {
                        return oItem.getKey() === sGuessedKey;
                    });
                    if (oMatch) {
                        sSelectedKey = oMatch.getKey();
                        oCombo.setSelectedKey(sSelectedKey);
                    }
                }

                sSelectedKey = sSelectedKey ? String(sSelectedKey) : "";

                oFormModel.setProperty("/COMPANYID", sSelectedKey);
                oFormModel.setProperty("/CEDIID", "");

                if (sSelectedKey) {
                    this._updateCedisForCompany(sSelectedKey, "");
                    this._setComboValueState("companyCombo", "None");
                    this._setComboValueState("cediCombo", "None");
                } else {
                    this._clearCediData();
                    var bHasInput = !!sInputValue.trim();
                    this._setComboValueState("companyCombo", bHasInput ? "Error" : "None", bHasInput ? "Selecciona una sociedad válida." : "");
                }
            },

            onCediComboChange: function (oEvent) {
                var oCombo = oEvent.getSource();
                var oFormModel = this.getView().getModel("formModel");
                var oCatalogModel = this.getView().getModel("catalogModel");
                if (!oCombo || !oFormModel) {
                    return;
                }

                var oSelectedItem = oEvent.getParameter("selectedItem");
                var sSelectedKey = oSelectedItem ? oSelectedItem.getKey() : oCombo.getSelectedKey();
                var sInputValue = oEvent.getParameter("newValue") || "";

                if (!sSelectedKey && sInputValue) {
                    var sGuessedKey = this._extractKeyFromComboInput(sInputValue);
                    var aItems = oCombo.getItems() || [];
                    var oMatch = aItems.find(function (oItem) {
                        return oItem.getKey() === sGuessedKey;
                    });
                    if (oMatch) {
                        sSelectedKey = oMatch.getKey();
                        oCombo.setSelectedKey(sSelectedKey);
                    }
                }

                sSelectedKey = sSelectedKey ? String(sSelectedKey) : "";
                oFormModel.setProperty("/CEDIID", sSelectedKey);

                var bHasCedis = !!(oCatalogModel && oCatalogModel.getProperty("/hasCedis"));
                if (bHasCedis && !sSelectedKey) {
                    this._setComboValueState("cediCombo", "Error", "Selecciona un CEDI válido.");
                } else {
                    this._setComboValueState("cediCombo", "None");
                }
            },

            onRefresh: function () {
                this._loadUsersFromAPI(); // Recarga los usuarios desde la API
            },

            onAddUser: function () {
                var oView = this.getView(); // Obtiene la vista actual y lo asigna a oView. oView sirve para manipular la vista actual

                this.getView().getModel("viewModel").setProperty("/isEditMode", false); // La propiedad de edición es falsa al agregar un nuevo usuario

                var oFormModel = this.getView().getModel("formModel");
                var oBlankUser = this._getBlankUser();
                oBlankUser.USERID = this._generateUserId("");
                oBlankUser.ORIGINAL_USERID = "";
                this._ensureDetailRowStructure(oBlankUser);
                oBlankUser.ACTIVED = oBlankUser.DETAIL_ROW.ACTIVED;
                oBlankUser.DELETED = oBlankUser.DETAIL_ROW.DELETED;
                oFormModel.setData(oBlankUser); // Resetea el modelo del formulario a valores en blanco
                this._setComboValueState("companyCombo", "None");
                this._setComboValueState("cediCombo", "None");
                this._clearCediData();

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

                var oFormModel = this.getView().getModel("formModel");
                var sOriginalRaw = (oFormModel.getProperty("/USERID") || "").toString().trim();
                oFormModel.setProperty("/ORIGINAL_USERID", sOriginalRaw);
                var sSanitizedId = this._sanitizeUserId(sOriginalRaw);
                oFormModel.setProperty("/USERID", sSanitizedId);
                var sBirthdate = this._formatDateForInput(oFormModel.getProperty("/BIRTHDATE"));
                oFormModel.setProperty("/BIRTHDATE", sBirthdate);
                var oDetail = this._ensureDetailRowStructure(oFormModel.getData());
                oFormModel.setProperty("/DETAIL_ROW/ACTIVED", oDetail.ACTIVED);
                oFormModel.setProperty("/DETAIL_ROW/DELETED", oDetail.DELETED);
                oFormModel.setProperty("/DETAIL_ROW/DETAIL_ROW_REG", oDetail.DETAIL_ROW_REG);
                oFormModel.setProperty("/ACTIVED", oDetail.ACTIVED);
                oFormModel.setProperty("/DELETED", oDetail.DELETED);
                this._syncFormComboboxes();
                this._setComboValueState("companyCombo", "None");
                this._setComboValueState("cediCombo", "None");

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
                if (!this._validateUsername()) { return; }
                if (!this._validateUserId()) { return; }
                if (!this._validateEmail()) { return; }
                if (!this._validatePhoneAndExtension()) { return; }
                if (!this._validateCompanyAndCedi()) { return; }

                var bIsEditMode = this.getView().getModel("viewModel").getProperty("/isEditMode");
                if (bIsEditMode) {
                    this._updateUser();
                } else {
                    this._createUser();
                }
            },

            _getInitialsFromName: function (sUsername) {
                var s = (sUsername || "").toString().trim();
                var aParts = s.split(/\s+/).filter(Boolean);
                var getInitial = function (part) {
                    if (!part) {
                        return "X";
                    }
                    var ch = part.charAt(0);
                    return ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase() || "X";
                };
                var initials = [getInitial(aParts[0]), getInitial(aParts[1]), getInitial(aParts[2])];
                return initials.join("");
            },

            _formatDateForInput: function (sDate) {
                if (!sDate) {
                    return "";
                }
                var oDate = new Date(sDate);
                if (isNaN(oDate.getTime())) {
                    return "";
                }
                return oDate.toISOString().slice(0, 10);
            },

            _normalizeBirthdate: function (sDate) {
                if (!sDate) {
                    return "";
                }
                if (typeof sDate === "string" && sDate.length >= 10) {
                    var clean = sDate.slice(0, 10);
                    var oCheck = new Date(clean);
                    if (!isNaN(oCheck.getTime())) {
                        return clean;
                    }
                }
                var oDate = new Date(sDate);
                if (isNaN(oDate.getTime())) {
                    return "";
                }
                return oDate.toISOString().slice(0, 10);
            },

            _ensureDetailRowStructure: function (oUserData) {
                var oTarget = oUserData || {};
                var oDetail = oTarget.DETAIL_ROW;
                if (!oDetail || typeof oDetail !== "object") {
                    oDetail = {};
                }
                var bActive = typeof oDetail.ACTIVED === "boolean" ? oDetail.ACTIVED : true;
                var aReg = Array.isArray(oDetail.DETAIL_ROW_REG) ? oDetail.DETAIL_ROW_REG : [];
                var oNormalized = {
                    ACTIVED: !!bActive,
                    DELETED: !bActive,
                    DETAIL_ROW_REG: aReg
                };
                oTarget.DETAIL_ROW = oNormalized;
                oTarget.ACTIVED = oNormalized.ACTIVED;
                oTarget.DELETED = oNormalized.DELETED;
                return oNormalized;
            },

            _parseErrorMessage: function (oPayload, sFallback) {
                if (oPayload) {
                    if (typeof oPayload === "string") {
                        return oPayload;
                    }
                    if (oPayload.messageUSR) {
                        return oPayload.messageUSR;
                    }
                    if (oPayload.message) {
                        return oPayload.message;
                    }
                        if (Array.isArray(oPayload.data) && oPayload.data.length > 0) {
                            for (var i = 0; i < oPayload.data.length; i++) {
                                var entry = oPayload.data[i];
                                if (!entry) {
                                    continue;
                                }
                                if (entry.messageUSR) {
                                    return entry.messageUSR;
                                }
                                if (entry.message) {
                                    return entry.message;
                                }
                                if (entry.messageDEV) {
                                    return entry.messageDEV;
                                }
                            }
                        }
                        if (oPayload.data && !Array.isArray(oPayload.data) && typeof oPayload.data === "object") {
                            if (oPayload.data.messageUSR) {
                                return oPayload.data.messageUSR;
                            }
                            if (oPayload.data.message) {
                                return oPayload.data.message;
                            }
                            if (oPayload.data.messageDEV) {
                                return oPayload.data.messageDEV;
                            }
                        }
                    if (Array.isArray(oPayload.messages) && oPayload.messages.length > 0) {
                        var firstMsg = oPayload.messages[0];
                        if (firstMsg.messageUSR) {
                            return firstMsg.messageUSR;
                        }
                        if (firstMsg.message) {
                            return firstMsg.message;
                        }
                            if (firstMsg.messageDEV) {
                                return firstMsg.messageDEV;
                            }
                    }
                    if (oPayload.messageDEV) {
                        return oPayload.messageDEV;
                    }
                    if (oPayload.error && oPayload.error.message) {
                        return oPayload.error.message;
                    }
                }
                return sFallback || "Error del servidor.";
            },

            _sanitizeUserId: function (sCandidate) {
                var sUpper = (sCandidate || "").toString().toUpperCase();
                var result = "";
                var lettersCount = 0;
                var digitsCount = 0;

                for (var i = 0; i < sUpper.length; i++) {
                    var ch = sUpper.charAt(i);
                    var baseChar = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
                    var letterCandidate = baseChar.charAt(0);

                    if (lettersCount < 3 && /[A-Z]/.test(letterCandidate)) {
                        result += letterCandidate;
                        lettersCount++;
                    } else if (lettersCount >= 3 && digitsCount < 7 && /[0-9]/.test(ch)) {
                        result += ch;
                        digitsCount++;
                    }

                    if (lettersCount === 3 && digitsCount === 7) {
                        break;
                    }
                }

                return result;
            },

            // Genera un USERID de 10 caracteres: iniciales nombre/apellidos + 7 dígitos aleatorios
            _generateUserId: function (sUsername) {
                var initials = this._getInitialsFromName(sUsername);

                var sChars = "0123456789";
                var sRandom = "";
                for (var i = 0; i < 7; i++) {
                    var idx = Math.floor(Math.random() * sChars.length);
                    sRandom += sChars.charAt(idx);
                }

                return initials + sRandom;
            },

            // Live validation: Nombre (solo letras y espacios). Ej: "Roberto Velazquez"
            onUsernameLiveChange: function (oEvent) {
                var sValue = (oEvent && oEvent.getParameter) ? (oEvent.getParameter("value") || "") : "";
                var oInput = oEvent.getSource();
                var sTrimmed = sValue.trim();
                var reAllowedChars = /^[A-Za-zÁÉÍÓÚÜÑÇáéíóúüñç ]*$/;
                var reThreeNames = /^[A-Za-zÁÉÍÓÚÜÑÇáéíóúüñç]+(?: [A-Za-zÁÉÍÓÚÜÑÇáéíóúüñç]+){2,}$/;
                var bValidChars = reAllowedChars.test(sValue);
                var bEnoughNames = sTrimmed.length === 0 || reThreeNames.test(sTrimmed);
                var bValid = bValidChars && bEnoughNames;
                if (oInput && oInput.setValueState) {
                    if (!bValidChars) {
                        oInput.setValueState("Error");
                        oInput.setValueStateText("Sólo letras con acentos y espacios");
                    } else if (!bEnoughNames) {
                        oInput.setValueState("Error");
                        oInput.setValueStateText("Introduce al menos 3 nombres separados por espacio (ej: Roberto Rentería Pérez)");
                    } else {
                        oInput.setValueState("None");
                        oInput.setValueStateText("");
                    }
                }
                var oFormModel = this.getView().getModel("formModel");
                oFormModel.setProperty("/USERNAME", sValue);

                var bIsEditMode = this.getView().getModel("viewModel").getProperty("/isEditMode");
                if (bValid && !bIsEditMode) {
                    var sAutoId = this._generateUserId(sTrimmed);
                    oFormModel.setProperty("/USERID", sAutoId);
                    oFormModel.setProperty("/ORIGINAL_USERID", "");
                    var oUserIdInput = this.byId && this.byId("userIdInput");
                    if (oUserIdInput) {
                        oUserIdInput.setValue(sAutoId);
                        oUserIdInput.setValueState("None");
                        oUserIdInput.setValueStateText("");
                    }
                }
            },

            onUserIdLiveChange: function (oEvent) {
                var sValue = (oEvent && oEvent.getParameter) ? (oEvent.getParameter("value") || "") : "";
                var result = this._sanitizeUserId(sValue);

                var oInput = oEvent.getSource();
                if (oInput && oInput.getValue && result !== oInput.getValue()) {
                    oInput.setValue(result);
                }

                var oFormModel = this.getView().getModel("formModel");
                if (oFormModel) {
                    oFormModel.setProperty("/USERID", result);
                }

                var reFull = /^[A-Z]{3}\d{7}$/;
                var bValid = reFull.test(result);
                if (oInput && oInput.setValueState) {
                    if (result.length === 0) {
                        oInput.setValueState("Error");
                        oInput.setValueStateText("Requerido: 3 letras y 7 números (ej: RRP1234567)");
                    } else if (!bValid) {
                        oInput.setValueState("Error");
                        oInput.setValueStateText("Formato inválido. Debe tener 3 letras seguidas de 7 números");
                    } else {
                        oInput.setValueState("None");
                        oInput.setValueStateText("");
                    }
                }
            },

            onBirthdateChange: function (oEvent) {
                var oInput = oEvent.getSource();
                var sValue = (oEvent && oEvent.getParameter) ? (oEvent.getParameter("value") || "") : "";
                var bValid = oEvent && oEvent.getParameter("valid");
                var sNormalized = this._normalizeBirthdate(sValue);
                var oFormModel = this.getView().getModel("formModel");
                oFormModel.setProperty("/BIRTHDATE", sNormalized);

                if (oInput && oInput.setValueState) {
                    if (!sNormalized && sValue) {
                        oInput.setValueState("Error");
                        oInput.setValueStateText("Introduce una fecha válida (formato yyyy-MM-dd)");
                    } else if (bValid === false) {
                        oInput.setValueState("Error");
                        oInput.setValueStateText("Introduce una fecha válida (formato yyyy-MM-dd)");
                    } else {
                        oInput.setValueState("None");
                        oInput.setValueStateText("");
                    }
                }
            },

            onActiveToggle: function (oEvent) {
                var bSelected = !!(oEvent && oEvent.getParameter && oEvent.getParameter("selected"));
                var oFormModel = this.getView().getModel("formModel");
                var oData = oFormModel.getData();
                var oDetail = this._ensureDetailRowStructure(oData);
                oDetail.ACTIVED = bSelected;
                oDetail.DELETED = !bSelected;
                oFormModel.setProperty("/DETAIL_ROW/ACTIVED", oDetail.ACTIVED);
                oFormModel.setProperty("/DETAIL_ROW/DELETED", oDetail.DELETED);
                oFormModel.setProperty("/DETAIL_ROW/DETAIL_ROW_REG", oDetail.DETAIL_ROW_REG);
                oFormModel.setProperty("/ACTIVED", oDetail.ACTIVED);
                oFormModel.setProperty("/DELETED", oDetail.DELETED);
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
                var re = /^[A-Za-zÁÉÍÓÚÜÑÇáéíóúüñç]+(?: [A-Za-zÁÉÍÓÚÜÑÇáéíóúüñç]+){2,}$/;
                var ok = re.test(s);
                var oInput = this.byId && this.byId("usernameInput");
                if (oInput) {
                    oInput.setValueState(ok ? "None" : "Error");
                    oInput.setValueStateText(ok ? "" : "Empleado obligatorio. Usa mínimo 3 nombres con letras y espacios");
                }
                if (!ok) MessageBox.error("Empleado inválido. Captura al menos 3 nombres con letras y espacios (ej: Roberto Rentería Pérez).");
                return ok;
            },

            _validateUserId: function () {
                var oForm = this.getView().getModel("formModel");
                var sUserIdRaw = (oForm.getProperty("/USERID") || "").toString();
                var sUserId = this._sanitizeUserId(sUserIdRaw);
                oForm.setProperty("/USERID", sUserId);
                var sOriginal = (oForm.getProperty("/ORIGINAL_USERID") || "").toString().trim();
                var oInput = this.byId && this.byId("userIdInput");
                if (oInput && oInput.getValue && oInput.getValue() !== sUserId) {
                    oInput.setValue(sUserId);
                }
                var re = /^[A-Z]{3}\d{7}$/;
                var bPatternOk = re.test(sUserId);

                var sName = (oForm.getProperty("/USERNAME") || "").toString().trim();
                var sExpected = this._getInitialsFromName(sName);
                var bInitialsOk = bPatternOk && sUserId.slice(0, 3) === sExpected;
                if (!sOriginal) {
                    sOriginal = sUserId;
                    oForm.setProperty("/ORIGINAL_USERID", sOriginal);
                }
                var ok = bPatternOk && bInitialsOk;

                if (oInput) {
                    if (!bPatternOk) {
                        oInput.setValueState("Error");
                        oInput.setValueStateText("Formato inválido. Debe tener 3 letras seguidas de 7 números");
                    } else if (!bInitialsOk) {
                        oInput.setValueState("Error");
                        oInput.setValueStateText("Las primeras 3 letras deben coincidir con el nombre capturado");
                    } else {
                        oInput.setValueState("None");
                        oInput.setValueStateText("");
                    }
                }

                if (!ok) {
                    var sMsg = !bPatternOk
                        ? "ID inválido. Usa el formato LLLNNNNNNN (ej: RRP1234567)."
                        : "Las 3 primeras letras del ID deben corresponder al nombre capturado.";
                    MessageBox.error(sMsg);
                }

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

            _validateCompanyAndCedi: function () {
                var oFormModel = this.getView().getModel("formModel");
                var oCatalogModel = this.getView().getModel("catalogModel");
                var sCompany = oFormModel ? oFormModel.getProperty("/COMPANYID") : "";
                var sCedi = oFormModel ? oFormModel.getProperty("/CEDIID") : "";
                sCompany = sCompany !== undefined && sCompany !== null ? String(sCompany).trim() : "";
                sCedi = sCedi !== undefined && sCedi !== null ? String(sCedi).trim() : "";

                var bValid = true;
                if (!sCompany) {
                    this._setComboValueState("companyCombo", "Error", "Selecciona una sociedad.");
                    bValid = false;
                }

                var bHasCedis = !!(oCatalogModel && oCatalogModel.getProperty("/hasCedis"));
                if (bHasCedis && !sCedi) {
                    this._setComboValueState("cediCombo", "Error", "Selecciona un CEDI.");
                    bValid = false;
                }

                if (!bValid) {
                    MessageBox.error("Completa los campos obligatorios de compañía y CEDI.");
                }

                return bValid;
            },

            _createUser: function () {
                var oNewUserData = JSON.parse(JSON.stringify(this.getView().getModel("formModel").getData())); // <-- Clonar 'formModel'

                // Asignar USERID automático si no existe (o si estamos en creación)
                if (!oNewUserData.USERID) {
                    oNewUserData.USERID = this._generateUserId(oNewUserData.USERNAME);
                }

                oNewUserData.USERID = this._sanitizeUserId(oNewUserData.USERID);
                delete oNewUserData.ORIGINAL_USERID;
                delete oNewUserData._id;
                var sBirthCreate = this._normalizeBirthdate(oNewUserData.BIRTHDATE);
                if (sBirthCreate) {
                    oNewUserData.BIRTHDATE = sBirthCreate;
                } else {
                    delete oNewUserData.BIRTHDATE;
                }
                var oDetailCreate = this._ensureDetailRowStructure(oNewUserData);
                oDetailCreate.DELETED = !oDetailCreate.ACTIVED;
                oNewUserData.ACTIVED = oDetailCreate.ACTIVED;
                oNewUserData.DELETED = oDetailCreate.DELETED;
                oNewUserData.DETAIL_ROW = oDetailCreate;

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
                    var sUrl = "https://gadev-usuarios.onrender.com/api/users/crud?ProcessType=postUsuario&DBServer=MongoDB&LoggedUser=AGUIZARE";

                    return fetch(sUrl, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(oFinalPayload),
                    })
                        .then(function (response) {
                            if (!response.ok) {
                                return response.json().then(function (errorData) {
                                    var sMsg = this._parseErrorMessage(errorData, "Error del servidor: " + response.status);
                                    throw new Error(sMsg);
                                }.bind(this));
                            }
                            return response.json();
                        }.bind(this))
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
                const oUpdatedUserData = JSON.parse(JSON.stringify(this.getView().getModel("formModel").getData()));
                oUpdatedUserData.USERID = this._sanitizeUserId(oUpdatedUserData.USERID);
                oUpdatedUserData.ORIGINAL_USERID = (oUpdatedUserData.ORIGINAL_USERID || "").toString().trim();
                const sBirthUpdate = this._normalizeBirthdate(oUpdatedUserData.BIRTHDATE);
                if (sBirthUpdate) {
                    oUpdatedUserData.BIRTHDATE = sBirthUpdate;
                } else {
                    delete oUpdatedUserData.BIRTHDATE;
                }
                var oDetailUpdate = this._ensureDetailRowStructure(oUpdatedUserData);
                oDetailUpdate.DELETED = !oDetailUpdate.ACTIVED;
                oUpdatedUserData.ACTIVED = oDetailUpdate.ACTIVED;
                oUpdatedUserData.DELETED = oDetailUpdate.DELETED;
                oUpdatedUserData.DETAIL_ROW = oDetailUpdate;

                delete oUpdatedUserData._id;
                delete oUpdatedUserData.REGUSER;
                delete oUpdatedUserData.MODUSER;
                delete oUpdatedUserData.REGDATE;
                delete oUpdatedUserData.REGTIME;
                delete oUpdatedUserData.MODDATE;
                delete oUpdatedUserData.MODTIME;
                delete oUpdatedUserData.__v;

                console.log(oUpdatedUserData);
                 const oFinalPayload = { usuario: oUpdatedUserData };
 
                 const sUrl =
                     "https://gadev-usuarios.onrender.com/api/users/crud?ProcessType=updateOne&DBServer=MongoDB&LoggedUser=AGUIZARE";
 
                 fetch(sUrl, {
                     method: "POST",
                     headers: { "Content-Type": "application/json" },
                     body: JSON.stringify(oFinalPayload),
                 })
                     .then((response) => {
                         if (!response.ok) {
                             return response.json().then((err) => {
                                 var sMsg = this._parseErrorMessage(err, "Error del servidor");
                                 throw new Error(sMsg);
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
                var oBinding = oTable.getBinding("items") || oTable.getBinding("rows");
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

            // Selección de usuario en la tabla móvil
            onRowSelect: function (oEvent) {
                var oViewModel = this.getView().getModel("viewModel");
                var oListItem = oEvent.getParameter("listItem");
                var bSelected = oEvent.getParameter("selected");

                if (bSelected && oListItem && oListItem.getBindingContext) {
                    var oContext = oListItem.getBindingContext("usersModel");
                    if (oContext) {
                        oViewModel.setProperty("/selectedUser", oContext.getObject());
                        return;
                    }
                }

                var oTable = oEvent.getSource();
                if (oTable && oTable.getSelectedItem) {
                    var oSelected = oTable.getSelectedItem();
                    if (oSelected && oSelected.getBindingContext) {
                        var oSelectedContext = oSelected.getBindingContext("usersModel");
                        if (oSelectedContext) {
                            oViewModel.setProperty("/selectedUser", oSelectedContext.getObject());
                            return;
                        }
                    }
                }

                oViewModel.setProperty("/selectedUser", null);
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
                    "https://gadev-usuarios.onrender.com/api/users/crud?ProcessType=deleteUsuario&DBServer=MongoDB&LoggedUser=AGUIZARE"; // 🔹 URL de borrado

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
                    "https://gadev-usuarios.onrender.com/api/users/crud?ProcessType=getAll&DBServer=MongoDB&LoggedUser=AGUIZARE";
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