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
            // Puedes agregar lógica de inicialización aquí si es necesario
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

            // Nota: La propiedad /useCosmos se actualiza automáticamente
            // por el data binding (two-way) del switch.
        },

        /**
         * Manejador para el switch de Tema (Dark Mode)
         * @param {sap.ui.base.Event} oEvent
         */
        onThemeChange: function (oEvent) {
            const bState = oEvent.getParameter("state");
            
            // Usamos el tema 'sap_horizon' (que tienes en tu ui5.yaml) como base
            const sTheme = bState ? "sap_horizon_dark" : "sap_horizon";

            // Aplicamos el tema globalmente usando el Core de UI5
            Core.applyTheme(sTheme);
            MessageToast.show("Tema cambiado a: " + sTheme);
        }

    });
});