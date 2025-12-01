sap.ui.define([
    "com/my/users/controller/BaseController", // <-- Asegúrate de que este archivo exista y tenga getRouter()
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageBox",
    "sap/m/MessageToast"
], function (BaseController, JSONModel, MessageBox, MessageToast) {
    "use strict";

    return BaseController.extend("com.my.users.controller.RolesAssignment", {

        onInit: function () {
            const oRolesModel = new JSONModel({ value: [] });
            this.getView().setModel(oRolesModel, "roles");

            const oViewModel = new JSONModel({
                userId: "",
                busy: false,
                selectedRole: null,
                isEditMode: false
            });
            this.getView().setModel(oViewModel, "view");

            //  getRouter() viene de BaseController
            this.getRouter().getRoute("assignRoles").attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: async function (oEvent) {
            const sUserId = oEvent.getParameter("arguments").userId;
            const oViewModel = this.getView().getModel("view");

            oViewModel.setProperty("/userId", sUserId);
            oViewModel.setProperty("/busy", true);

            // Limpia selecciones previas
            const oTable = this.byId("rolesTable");
            if (oTable) {
                oTable.removeSelections(true);
            }

            // Carga todos los roles y luego marca los roles ya asignados a este usuario
            try {
                await this._loadAllRoles();
                if (sUserId) {
                    await this._loadAssignedRoles(sUserId);
                }
            } finally {
                oViewModel.setProperty("/busy", false);
            }
        },

        _loadAllRoles: async function () {
            const oRolesModel = this.getView().getModel("roles");
            const oViewModel = this.getView().getModel("view");
            const sUrl = "https://gadev-usuarios.onrender.com/api/roles/crud?ProcessType=getAll&DBServer=MongoDB&LoggedUser=FRONTEND";
            try {
                const response = await fetch(sUrl, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ rol: {} })
                });
                if (!response.ok) {
                    throw new Error("Error HTTP: " + response.status);
                }
                const data = await response.json();
                const aRoles = data?.value?.[0]?.data?.[0]?.dataRes || [];
                if (aRoles.length > 0) {
                    oRolesModel.setData({ value: aRoles });
                } else {
                    MessageToast.show("No se encontraron roles disponibles.");
                    oRolesModel.setData({ value: [] });
                }
            } catch (error) {
                console.error("Error al obtener roles:", error);
                MessageBox.error("No se pudieron cargar los roles. Error de conexión o API.");
            } finally {
                oViewModel.setProperty("/busy", false);
            }
        },

        // Carga los roles ya asignados al usuario y marca las filas en la tabla
        _loadAssignedRoles: async function (sUserId) {
            if (!sUserId) return;
            const sUrl = "hhttps://gadev-usuarios.onrender.com/api/users/crud?ProcessType=getById&DBServer=MongoDB&LoggedUser=AGUIZARE";
            try {
                const response = await fetch(sUrl, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ usuario: { USERID: sUserId } })
                });
                if (!response.ok) throw new Error("Error HTTP: " + response.status);
                const data = await response.json();
                const aAssigned = data?.value?.[0]?.data?.[0]?.dataRes?.ROLES || [];
                const aAssignedIds = aAssigned.map(r => r.ROLEID).filter(Boolean);
                this._markAssignedRoles(aAssignedIds);
            } catch (error) {
                console.error("Error al obtener roles asignados:", error);
            }
        },

        _markAssignedRoles: function (aAssignedIds) {
            const oTable = this.byId("rolesTable");
            if (!oTable) return;
            // Limpia selecciones previas
            oTable.removeSelections(true);

            const oBinding = oTable.getBinding("items");
            if (!oBinding) return;

            // Espera a que el binding cambie (los items se rendericen) antes de marcar
            oBinding.attachEventOnce("change", () => {
                const aItems = oTable.getItems() || [];
                aItems.forEach(item => {
                    const oCtx = item.getBindingContext("roles");
                    if (!oCtx) return;
                    const sRoleId = oCtx.getProperty("ROLEID");
                    if (aAssignedIds.indexOf(sRoleId) !== -1) {
                        item.setSelected(true);
                    }
                });
            });
        },

        // --- CRUD de Roles ---
        onAddRole: function () {
            var oView = this.getView();
            this.getView().getModel("view").setProperty("/isEditMode", false);
            this._getRoleFormModel().setData({ ROLEID: "", ROLENAME: "", DESCRIPTION: "", ACTIVED: true, DELETED: false });
            if (!this._pRoleFormDialog) {
                this._pRoleFormDialog = sap.ui.core.Fragment.load({
                    name: "com.my.users.fragment.AddRoleDialog",
                    type: "XML",
                    controller: this
                }).then(function (oDialog) {
                    oView.addDependent(oDialog);
                    return oDialog;
                });
            }
            this._pRoleFormDialog.then(function (oDialog) { oDialog.open(); });
        },

        onEditRole: function () {
            var oView = this.getView();
            const oSelectedRole = this.getView().getModel("view").getProperty("/selectedRole");
            if (!oSelectedRole) {
                MessageToast.show("Selecciona un rol para editar.");
                return;
            }
            this.getView().getModel("view").setProperty("/isEditMode", true);
            this._getRoleFormModel().setData(Object.assign({}, oSelectedRole));
            if (!this._pRoleFormDialog) {
                this._pRoleFormDialog = sap.ui.core.Fragment.load({
                    name: "com.my.users.fragment.AddRoleDialog",
                    type: "XML",
                    controller: this
                }).then(function (oDialog) {
                    oView.addDependent(oDialog);
                    return oDialog;
                });
            }
            this._pRoleFormDialog.then(function (oDialog) { oDialog.open(); });
        },

        onCancelRoleForm: function () {
            this._pRoleFormDialog.then(function (oDialog) { oDialog.close(); });
        },

        onSaveRole: function () {
            const bIsEditMode = this.getView().getModel("view").getProperty("/isEditMode");
            if (bIsEditMode) {
                this._updateRole();
            } else {
                this._createRole();
            }
        },

        _getRoleFormModel: function () {
            if (!this.getView().getModel("roleFormModel")) {
                this.getView().setModel(new JSONModel({}), "roleFormModel");
            }
            return this.getView().getModel("roleFormModel");
        },

        _createRole: function () {
            const oNewRoleData = this._getRoleFormModel().getData();
            if (!oNewRoleData.ROLEID || !oNewRoleData.ROLENAME) {
                MessageBox.error("Por favor, completa los campos obligatorios.");
                return;
            }
            const sUrl = "https://gadev-usuarios.onrender.com/api/roles/crud?ProcessType=postRol&DBServer=MongoDB&LoggedUser=FRONTEND";
            fetch(sUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ rol: oNewRoleData })
            })
                .then(response => {
                    if (!response.ok) {
                        return response.json().then(errorData => { throw new Error(errorData.message || "Error del servidor: " + response.status); });
                    }
                    return response.json();
                })
                .then(data => {
                    MessageToast.show("Rol agregado correctamente.");
                    this._loadAllRoles();
                    this.onCancelRoleForm();
                })
                .catch(error => {
                    console.error("Error al guardar rol:", error);
                    MessageBox.error("No se pudo crear el rol: " + error.message);
                });
        },

        _updateRole: function () {
            const oRawData = this._getRoleFormModel().getData();
            const oUpdatedRoleData = this._cleanRolePayload(oRawData);

            delete oUpdatedRoleData._id;
            delete oUpdatedRoleData.__v;

            if (!oUpdatedRoleData.ROLEID) {
                MessageBox.error("Falta el ID del rol para actualizar.");
                return;
            }
            const sUrl = "https://gadev-usuarios.onrender.com/api/roles/crud?ProcessType=updateOne&DBServer=MongoDB&LoggedUser=FRONTEND";
            fetch(sUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ rol: oUpdatedRoleData })
            })
                .then(response => {
                    if (!response.ok) {
                        return response.json().then(errorData => { throw new Error(errorData.message || "Error del servidor: " + response.status); });
                    }
                    return response.json();
                })
                .then(data => {
                    MessageToast.show("Rol actualizado correctamente.");
                    this._loadAllRoles();
                    this.onCancelRoleForm();
                })
                .catch(error => {
                    console.error("Error al actualizar rol:", error);
                    MessageBox.error("No se pudo actualizar el rol: " + error.message);
                });
        },

        _cleanRolePayload: function (oDirtyRole) {
            // 1. Estructura base permitida
            const oCleanRole = {
                ROLEID: oDirtyRole.ROLEID,
                ROLENAME: oDirtyRole.ROLENAME,
                DESCRIPTION: oDirtyRole.DESCRIPTION,
                ACTIVED: oDirtyRole.ACTIVED,
                DELETED: oDirtyRole.DELETED,
                PROCESS: [] // Reiniciamos los procesos para limpiarlos también
            };

            // 2. Limpiamos el array de PROCESS si existe
            if (oDirtyRole.PROCESS && Array.isArray(oDirtyRole.PROCESS)) {
                oCleanRole.PROCESS = oDirtyRole.PROCESS.map(proc => {
                    // Por cada proceso, copiamos solo lo necesario
                    const cleanProc = {
                        NAMEAPP: proc.NAMEAPP,
                        PROCESSID: proc.PROCESSID,
                        PRIVILEGE: []
                    };

                    // 3. Limpiamos los PRIVILEGE dentro del proceso
                    if (proc.PRIVILEGE && Array.isArray(proc.PRIVILEGE)) {
                        cleanProc.PRIVILEGE = proc.PRIVILEGE.map(priv => {
                            return { PRIVILEGEID: priv.PRIVILEGEID };
                        });
                    }
                    return cleanProc;
                });
            }

            return oCleanRole;
        },

        onDeleteRole: function () {
            const oSelectedRole = this.getView().getModel("view").getProperty("/selectedRole");
            if (!oSelectedRole || !oSelectedRole.ROLEID) {
                MessageToast.show("Selecciona un rol para eliminar.");
                return;
            }
            MessageBox.confirm(`¿Desea eliminar el rol ${oSelectedRole.ROLENAME}?`, {
                title: "Confirmar Eliminación",
                onClose: (oAction) => {
                    if (oAction === MessageBox.Action.OK) {
                        this._deleteRole(oSelectedRole.ROLEID);
                    }
                }
            });
        },

        _deleteRole: function (sRoleId) {
            const sUrl = "https://gadev-usuarios.onrender.com/api/roles/crud?ProcessType=deleteRol&DBServer=MongoDB&LoggedUser=FRONTEND";
            fetch(sUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ rol: { ROLEID: sRoleId } })
            })
                .then(response => {
                    if (!response.ok) {
                        return response.json().then(errorData => { throw new Error(errorData.message || "Error del servidor: " + response.status); });
                    }
                    return response.json();
                })
                .then(data => {
                    MessageToast.show("Rol eliminado correctamente.");
                    this._loadAllRoles();
                })
                .catch(error => {
                    console.error("Error al eliminar rol:", error);
                    MessageBox.error("No se pudo eliminar el rol: " + error.message);
                });
        },

        // --- Buscar roles (filtro local por nombre o id) ---
        onSearchRole: function (oEvent) {
            var sQuery = oEvent.getParameter("query") || oEvent.getParameter("newValue") || oEvent.getParameter("value") || "";
            sQuery = (sQuery || "").toString().trim().toLowerCase();
            var oTable = this.byId("rolesTable");
            if (!oTable) return;
            var oBinding = oTable.getBinding("items");
            if (!oBinding) return;
            if (!sQuery) {
                oBinding.filter([]);
                return;
            }
            var aFilters = [
                new sap.ui.model.Filter({ path: "ROLENAME", operator: sap.ui.model.FilterOperator.Contains, value1: sQuery }),
                new sap.ui.model.Filter({ path: "ROLEID", operator: sap.ui.model.FilterOperator.Contains, value1: sQuery })
            ];
            oBinding.filter(new sap.ui.model.Filter({ filters: aFilters, and: false }));
        },

        // --- Selección de fila de rol ---
        onRowSelectRole: function (oEvent) {
            const bSelected = oEvent.getParameter("selected");
            const oListItem = oEvent.getParameter("listItem");
            const oContext = oListItem.getBindingContext("roles");
            const oViewModel = this.getView().getModel("view");
            if (bSelected) {
                const oSelectedRole = oContext.getObject();
                oViewModel.setProperty("/selectedRole", oSelectedRole);
            } else {
                oViewModel.setProperty("/selectedRole", null);
            }
        },
        
        onAssignRolesPress: function () {
            const oTable = this.byId("rolesTable");
            const aSelectedItems = oTable.getSelectedItems(); 
            
            if (aSelectedItems.length === 0) {
                MessageToast.show("Por favor, seleccione al menos un rol para asignar.");
                return;
            }

            const oViewModel = this.getView().getModel("view");
            const sUserId = oViewModel.getProperty("/userId");

            const aRoleIds = aSelectedItems.map(item => {
                return item.getBindingContext("roles").getProperty("ROLEID");
            });

            MessageBox.confirm(`¿Desea asignar ${aRoleIds.length} rol(es) al usuario ${sUserId}?`, {
                title: "Confirmar Asignación",
                onClose: (oAction) => {
                    if (oAction === MessageBox.Action.OK) {
                        this._executeAssignment(sUserId, aRoleIds);
                    }
                }
            });
        },

        _executeAssignment: async function (sUserId, aRoleIds) {
            const oViewModel = this.getView().getModel("view");
            oViewModel.setProperty("/busy", true);

            const sUrl = `https://gadev-usuarios.onrender.com/api/users/crud?ProcessType=assignRol&DBServer=MongoDB&LoggedUser=AGUIZARE`;
            
            let iSuccessCount = 0;
            let aErrors = [];

            const aPromises = aRoleIds.map(sRoleId => {
                const requestBody = {
                    usuario: {
                        USERID: sUserId,
                        ROLEID: sRoleId 
                    }
                };
                
                return fetch(sUrl, {
                    method: "POST", 
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(requestBody),
                }).then(response => response.json())
                  .then(data => {
                      if (data.value[0].success) {
                          iSuccessCount++;
                      } else {
                          aErrors.push(sRoleId);
                      }
                  });
            });

            try {
                await Promise.all(aPromises);
                oViewModel.setProperty("/busy", false);

                if (aErrors.length > 0) {
                    MessageBox.error(`Se asignaron ${iSuccessCount} roles. Fallaron: ${aErrors.join(", ")}`);
                } else {
                    MessageBox.success(`¡Éxito! Se asignaron ${iSuccessCount} rol(es).`, {
                        onClose: () => {
                            // Regresamos al perfil del usuario
                            this.onNavBack();
                        }
                    });
                }
            } catch (error) {
                oViewModel.setProperty("/busy", false);
                MessageBox.error("Error de red al asignar roles: " + error.message);
            }
        },

        onNavBack: function () {
            const sUserId = this.getView().getModel("view").getProperty("/userId");
            
            // Asumimos que getRouter() viene de BaseController
            this.getRouter().navTo("profile", {
                userId: sUserId
            }, true /* bReplace: true (reemplaza la página en el historial) */); 
        }
    });
});