sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/core/Core", // Necesitamos el Core para cambiar el tema
    "sap/m/MessageToast"
], function (Controller, Core, MessageToast) {
    "use strict";

    return Controller.extend("com.my.users.controller.Setting", {

        /**
         * @override
         */
        onInit: function () {
        
        },

        /**
         * Manejador para el switch de Base de Datos
         * @param {sap.ui.base.Event} oEvent
         */
        onDBChange: function (oEvent) {
            const bState = oEvent.getParameter("state");
            const sDBType = bState ? "AZURECOSMOS" : "MongoDB";
            
            // Obtenemos el modelo global y actualizamos la variable "databaseType"
            const oAppModel = this.getOwnerComponent().getModel("appModel");
            oAppModel.setProperty("/databaseType", sDBType);

            MessageToast.show("Base de datos seleccionada: " + sDBType);

  
        },

        onThemeChange: function (oEvent) {
            const bState = oEvent.getParameter("state");
            
       
            const sTheme = bState ? "sap_horizon_dark" : "sap_horizon";

            // Aplicamos el tema globalmente usando el Core de UI5
            Core.applyTheme(sTheme);
            MessageToast.show("Tema cambiado a: " + sTheme);
        }

    });
});