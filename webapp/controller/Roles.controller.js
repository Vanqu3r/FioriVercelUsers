sap.ui.define([
  "sap/ui/core/mvc/Controller",
  "sap/m/MessageToast",
  "sap/ui/model/json/JSONModel"
], function (Controller, MessageToast, JSONModel) {
  "use strict";

  return Controller.extend("com.my.users.controller.Roles", {

    onInit: function () {
      // Modelo auxiliar para control de vista (rol seleccionado, etc.)
      const viewModel = new JSONModel({
        selectedRole: null
      });
      this.getView().setModel(viewModel, "viewModel");

      // Cargar roles y aplicaciones
      this._getAllRoles();
      this._getAllApplications();
    },

// ============================================================
    //  OBTENER TODOS LOS ROLES
    // ============================================================
    _getAllRoles: async function () {
      try {
        const response = await fetch(
          "http://localhost:3333/api/roles/crud?ProcessType=getAll&DBServer=MongoDB&LoggedUser=admin",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ rol: {} })
          }
        );

        if (!response.ok) throw new Error("Error HTTP: " + response.status);

        const data = await response.json();
        console.log("///7 Respuesta Roles (raw): ", data);

        // Lógica de extracción de roles CORREGIDA:
        let roles = [];

        // 1. Caso OData anidado (la respuesta está en data.value[0].dataRes o similar)
        if (Array.isArray(data?.value) && data.value.length > 0) {
          // Asumimos que el array de roles está en dataRes dentro del primer elemento de value
          roles = data.value[0]?.dataRes || data.value[0]?.data || [];
        } 
        // 2. Otras estructuras de fallback
        else if (Array.isArray(data?.dataPaso?.dataRes)) {
          roles = data.dataPaso.dataRes;
        } else if (Array.isArray(data?.dataRes)) {
          roles = data.dataRes;
        } else if (Array.isArray(data?.data)) {
          roles = data.data;
        }

        // Si después de la extracción solo tenemos un objeto que NO es un array de roles 
        // y ese objeto tiene una propiedad dataRes o data, intentamos extraer de allí.
        if (!Array.isArray(roles) && roles?.dataRes) {
            roles = roles.dataRes;
        } else if (!Array.isArray(roles) && roles?.data) {
            roles = roles.data;
        }
        
        // Convertimos a array vacío si no es un array válido
        if (!Array.isArray(roles)) {
            roles = [];
        }


        console.log("Roles cargados (final):", roles);

        const oModel = new JSONModel(roles);
        this.getView().setModel(oModel, "roles");

        //  Ahora que roles debería ser un array de objetos de rol:
        if (roles.length > 0) {
          const oRolesTable = this.byId("tblRoles");

          if (oRolesTable) {
            // Aseguramos que la tabla ya tiene los datos antes de seleccionar (setSelectedIndex es sincrónico)
            
            // Forzar la selección del índice 0
            oRolesTable.setSelectedIndex(0);

            //Ejecutar la lógica de selección de rol para cargar las aplicaciones
            this.onRoleSelectionChange({
              getSource: () => oRolesTable,
            });
            console.log(" Primer rol seleccionado programáticamente.");
          } else {
            console.error(" La tabla con ID 'tblRoles' no fue encontrada. Asegúrate de que el ID es correcto en la View.");
          }
        } else {
             console.log(" No se encontraron roles para cargar.");
        }
        
      } catch (error) {
        console.error(" Error obteniendo roles:", error);
        MessageToast.show("No se pudieron cargar los roles.");
      }
    },

    // ============================================================
    // OBTENER TODAS LAS APLICACIONES
    // ============================================================
    _getAllApplications: async function () {
      try {
        const response = await fetch(
          "http://localhost:3333/api/application/crud?ProcessType=getAplications&dbserver=MongoDB&LoggedUser=admin",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ data: {} })
          }
        );

        if (!response.ok) throw new Error("Error HTTP: " + response.status);

        const data = await response.json();
        console.log(" Respuesta Aplicaciones (raw):", data);

        //  Tomar el arreglo correcto con las apps
        let apps = [];

        if (Array.isArray(data?.dataPaso?.dataRes)) {
          apps = data.dataPaso.dataRes;
        } else if (Array.isArray(data?.dataRes)) {
          apps = data.dataRes;
        } else if (Array.isArray(data?.data)) {
          // Si viene anidado (como tu backend)
          if (Array.isArray(data.data[0]?.dataRes)) {
            apps = data.data[0].dataRes;
          } else {
            apps = data.data;
          }
        }

        console.log(" Aplicaciones cargadas:", apps);

        const oModel = new JSONModel(apps);
        this.getView().setModel(oModel, "applications");
      } catch (error) {
        console.error(" Error obteniendo aplicaciones:", error);
        MessageToast.show("No se pudieron cargar las aplicaciones.");
      }
    },

    // ============================================================
    //  CUANDO SE SELECCIONA UN ROL
    // ============================================================
    onRoleSelectionChange: function (oEvent) {
      const oTable = oEvent.getSource();
      const oContext = oTable.getContextByIndex(oTable.getSelectedIndex());
      if (!oContext) return;

      const oSelectedRole = oContext.getObject();
      this.getView().getModel("viewModel").setProperty("/selectedRole", oSelectedRole);

      const allApps = this.getView().getModel("applications")?.getData() || [];
      const assignedApps = (oSelectedRole.PROCESS || []).map(p => p.NAMEAPP);

      const filtered = allApps.map(app => ({
        ...app,
        isSelected: assignedApps.includes(app.NAME)
      }));

      const oFilteredModel = new JSONModel(filtered);
      this.getView().setModel(oFilteredModel, "filteredApps");

      console.log(" Rol seleccionado:", oSelectedRole?.ROLENAME);
      console.log(" Aplicaciones filtradas:", filtered);
    },

    // ============================================================
    //  CUANDO SE MARCA/DESMARCA UNA APP
    // ============================================================
    onAppToggle: function (oEvent) {
      const oCtx = oEvent.getSource().getBindingContext("filteredApps");
      const app = oCtx.getObject();
      const selected = oEvent.getParameter("selected");

      console.log(` ${selected ? "Asignando" : "Quitando"} app ${app.NAME}`);
      // Aquí puedes hacer POST al backend para vincular/desvincular
    }
  });
});
