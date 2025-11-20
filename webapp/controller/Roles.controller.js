sap.ui.define([
  "sap/ui/core/mvc/Controller",
  "sap/m/MessageToast",
  "sap/m/MessageBox",
  "sap/ui/model/json/JSONModel"

],

  function (Controller, MessageToast, MessageBox, JSONModel) {
    "use strict";

    return Controller.extend("com.my.users.controller.Roles", {
      _sBaseUrl: "http://localhost:3333/api",

      _getApiParams: function () {
        const sDBType = this._oAppModel?.getProperty("/databaseType") || "MongoDB";
        return `DBServer=${sDBType}&LoggedUser=AQUIZARE`;
      },
      _getApiParamsApps: function () {
        const sDBType = this._oAppModel?.getProperty("/databaseType") || "MongoDB";
        return `dbserver=${sDBType}&LoggedUser=AQUIZARE`;
      },
      onInit: function () {
        this._oAppModel = this.getOwnerComponent().getModel("appModel");

        const viewModel = new JSONModel({
          selectedRole: null,
          selectedApp: null,
          dialogTitle: "", // Ya no es necesario
          dialogTitleApp: "",
          form: { ROLEID: "", ROLENAME: "", DESCRIPTION: "" }, // Se usa para Crear y Editar
          formApp: { APPID: "", NAME: "", DESCRIPTION: "" }
        });
        this.getView().setModel(viewModel, "viewModel");
        this._getAllRoles();
        this._getAllApplications();
      },

      // ============================================================
      // CARGA DE ROLES
      // ============================================================

      _getAllRoles: async function () {
        try {
          const response = await fetch(`${this._sBaseUrl}/roles/crud?ProcessType=getAll&${this._getApiParams()}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" }
          });

          const data = await response.json();
          console.log("Roles RAW:", data);
          const roles = data?.value?.[0]?.data?.[0]?.dataRes || [];

          const model = new JSONModel({ value: roles });
          this.getView().setModel(model, "roles");

          // GUARDAR COPIA ORIGINAL PARA RESETEAR BÚSQUEDA
          this.getView().setModel(new JSONModel({ value: roles }), "rolesOriginal");

          // Seleccionar el primer elemento si hay datos
          if (roles.length > 0) {
            const tbl = this.byId("tblRoles");
            tbl.setSelectedIndex(0);
            this.onRoleSelectionChange({ getSource: () => tbl });
          }
        } catch (err) {
          MessageToast.show("Error cargando roles");
        }
      },


      // ============================================================
      // CARGA DE APLICACIONES
      // ============================================================

      _getAllApplications: async function () {
        try {
          const response = await fetch(`${this._sBaseUrl}/application/crud?ProcessType=getAplications&${this._getApiParamsApps()}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" }
          });

          const data = await response.json();
          console.log("APPS RAW:", data);
          const apps =
            data?.dataPaso?.dataRes ||
            data?.data?.[0]?.dataRes ||
            data?.dataRes || [];
          this.getView().setModel(new JSONModel(apps), "applications");

          //GUARDAR COPIA ORIGINAL DE APPS
          this.getView().setModel(new JSONModel(apps), "appsOriginal");
        } catch (err) {
          MessageToast.show("Error cargando aplicaciones");
        }
      },

      // ============================================================
      // SELECCIÓN DE ROL
      // ============================================================

      onRoleSelectionChange: function (oEvent) {
        const tbl = oEvent.getSource();
        const ctx = tbl.getContextByIndex(tbl.getSelectedIndex());
        if (!ctx) {
          // Si deseleccionamos todo
          this.getView().getModel("viewModel").setProperty("/selectedRole", null);
          this.getView().setModel(new JSONModel([]), "filteredApps");
          return;
        };

        const role = ctx.getObject();
        this.getView().getModel("viewModel").setProperty("/selectedRole", role);
        const allApps = this.getView().getModel("applications").getData();
        const assigned = (role.PROCESS || []).map(p => p.NAMEAPP);
        const filtered = allApps.map(app => ({
          ...app,
          Asignada: assigned.includes(app.NAME)
        }));
        this.getView().setModel(new JSONModel(filtered), "filteredApps");
        console.log("Rol Seleccionado:", role);
        console.log("Apps filtradas:", filtered);
      },

      // ============================================================
      // SELECCIÓN DE APP
      // ============================================================

      onAppSelectionChange: function (oEvent) {
        const tbl = oEvent.getSource();
        const ctx = tbl.getContextByIndex(tbl.getSelectedIndex());
        if (!ctx) {
          this.getView().getModel("viewModel").setProperty("/selectedApp", null);
          return;
        }
        const app = ctx.getObject();
        this.getView().getModel("viewModel").setProperty("/selectedApp", app);

      },


      // ============================================================
      // SEARCH ROLES
      // ============================================================

      onSearchRoles: function (oEvent) {
        const value = oEvent.getParameter("newValue").toLowerCase();
        const original =
          this.getView().getModel("rolesOriginal").getProperty("/value") || [];
        if (value === "") {
          this.getView().getModel("roles").setProperty("/value", original);
          return;
        }

        const filtrado = original.filter(r =>
          (r.ROLENAME || "").toLowerCase().includes(value) ||
          (r.DESCRIPTION || "").toLowerCase().includes(value)
        );
        this.getView().getModel("roles").setProperty("/value", filtrado);
      },

      // ============================================================
      // SEARCH APPS
      // ============================================================
      onSearchApps: function (oEvent) {

        const value = oEvent.getParameter("newValue").toLowerCase();
        const original =
          this.getView().getModel("appsOriginal").getData() || [];
        if (value === "") {
          // Al borrar el texto, volvemos a filtrar las apps para el rol seleccionado
          this.onRoleSelectionChange({ getSource: () => this.byId("tblRoles") });
          return;
        }

        // Filtramos las apps originales
        const appsFiltradas = original.filter(a =>
          (a.NAME || "").toLowerCase().includes(value) ||
          (a.DESCRIPTION || "").toLowerCase().includes(value)
        );

        // Volvemos a calcular si están asignadas para el rol actual
        const role = this.getView().getModel("viewModel").getProperty("/selectedRole");
        const assigned = (role?.PROCESS || []).map(p => p.NAMEAPP);
        const filtered = appsFiltradas.map(app => ({
          ...app,
          Asignada: assigned.includes(app.NAME)
        }));

        this.getView().setModel(new JSONModel(filtered), "filteredApps");
      },


      // ============================================================
      // UTILITY: Genera un ROLEID simple (si es necesario)
      // ============================================================
      _generateRoleId: function (roleName) {
        if (!roleName) return "";
        return "ROL_" + roleName.toUpperCase().replace(/\s/g, "_").substring(0, 15);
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
          }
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
          PROCESS: []
        });

        this.byId("roleDialog").open(); //  Abre el diálogo de CREACIÓN
      },


      // ============================================================
      // CRUD ROLES — Guardar (Paso 2: Confirmar Creación) 
      // ============================================================
      onCrearRol: async function () { //  Renombrado de onCreateRoleConfirm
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

        // USAMOS FUNCIÓN UNIFICADA para generar el body
        const body = this._buildRoleBody(form, true);

        console.log(" BODY FINAL ENVIADO (CREAR):", body);

        const url = `${this._sBaseUrl}/roles/crud?ProcessType=postRol&${this._getApiParams()}`;


        try {
          const res = await fetch(url, {
            method: "POST",
            headers: {
              "Content-Type": "application/json"
            },
            body: JSON.stringify(body)
          });

          if (!res.ok) {
            const errorData = await res.json();
            console.error("Error API:", errorData);
            throw new Error(errorData?.error?.message || "Error al crear rol");
          }

          const data = await res.json();
          console.log("CREATE OK:", data);

          sap.m.MessageToast.show("Rol creado correctamente");

          this.byId("roleDialog").close(); //Cierra el diálogo de CREACIÓN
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
        const role = this.getView().getModel("viewModel").getProperty("/selectedRole");
        if (!role) return;

        const vm = this.getView().getModel("viewModel");

        // Clonamos el objeto seleccionado para edición y lo cargamos en el formulario
        vm.setProperty("/form", { ...role });

        this.byId("dialogEditarRol").open(); //Abre el diálogo de EDICIÓN
      },

      //============================================================
      //CRUD ROL Guardar (Paso 2: Confirmar Edición) 
      //============================================================
      onEditarRol: async function () { //Renombrado de onEditRoleConfirm
        const vm = this.getView().getModel("viewModel");
        const form = vm.getProperty("/form");

        // Validación básica
        if (!form.ROLEID) {
          sap.m.MessageBox.error("ROLEID es obligatorio para la edición.");
          return;
        }

        //USAMOS FUNCIÓN UNIFICADA para generar el body
        const body = this._buildRoleBody(form, false);

        console.log("BODY FINAL ENVIADO (EDITAR):", body);

        const url = `${this._sBaseUrl}/roles/crud?ProcessType=updateOne&${this._getApiParams()}`;


        try {
          const response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body)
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
          sap.m.MessageBox.error(`No se pudo actualizar el rol: ${err.message}`);
        }
      },


      // ============================================================
      // CRUD ROLES — ELIMINAR (PASO 1: Muestra confirmación)
      // ============================================================
      onDeleteRolePress: function () {
        const vm = this.getView().getModel("viewModel");
        const role = vm.getProperty("/selectedRole");

        if (!role || !role.ROLEID) {
          return sap.m.MessageToast.show("Por favor, selecciona un rol primero.");
        }

        // Muestra el cuadro de diálogo de confirmación
        sap.m.MessageBox.confirm(
          `¿Estás seguro de que deseas eliminar permanentemente el rol "${role.ROLENAME}" con ID ${role.ROLEID}?`,
          {
            icon: sap.m.MessageBox.Icon.WARNING,
            title: "Confirmar Eliminación",
            actions: [sap.m.MessageBox.Action.DELETE, sap.m.MessageBox.Action.CANCEL],
            emphasizedAction: sap.m.MessageBox.Action.DELETE,
            onClose: function (sAction) {
              // Si el usuario presiona DELETE, ejecutamos la acción de la API
              if (sAction === sap.m.MessageBox.Action.DELETE) {
                this._executeDeleteRole(role.ROLEID);
              }
            }.bind(this) // El .bind(this) es crucial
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
              ROLEID: roleId
            }
          };

          console.log("BODY DELETE:", body);

          const url = `${this._sBaseUrl}/roles/crud?ProcessType=deleteRol&${this._getApiParams()}`;


          const response = await fetch(url, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify(body)
          });

          if (!response.ok) {
            const errorData = await response.json();
            console.error("Error API:", errorData);
            throw new Error(errorData?.error?.message || "Error al eliminar rol");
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
      }

      // onCloseAppDialog: function () { ... } (Si lo usas)

    });

  });