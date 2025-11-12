sap.ui.define([
    "./BaseController",
    "sap/ui/core/UIComponent",
    "sap/m/SplitApp"
], function (BaseController, UIComponent, SplitApp) {
    "use strict";

    return BaseController.extend("com.my.users.controller.App", {

        oRouter: null, // Guardamos el router aquí

        onInit: function () {
            // Aplica la clase de densidad
            this.getView().addStyleClass(
                this.getOwnerComponent().getContentDensityClass()
            );

            // ¡Paso Clave! Obtenemos e inicializamos el router
            this.oRouter = this.getOwnerComponent().getRouter();
            // No necesitas .initialize() aquí si el manifest lo maneja
        },


        onMenuButtonPress: function () {

            var oSplitApp = this.byId("app");

            if (oSplitApp) {

                var sMode = oSplitApp.getMode();

                if (sMode === sap.m.SplitAppMode.HideMode || sMode === sap.m.SplitAppMode.PopoverMode) {
                    if (oSplitApp.isMasterShown && oSplitApp.isMasterShown()) {
                        oSplitApp.hideMaster();
                    } else {
                        oSplitApp.showMaster();
                    }
                }
            } else {
                console.error("SplitApp con ID 'app' no encontrado.");
            }

        },


        onSideNavSelection: function (oEvent) {
            var oItem = oEvent.getParameter("listItem");
            // Obtenemos la clave (ej: "users", "roles")
            var sKey = oItem.getCustomData()[0].getValue();

            if (sKey) {

                this.oRouter.navTo(sKey);

                // Ocultar el menú en móviles después de la selección
                var oSplitApp = this.byId("app");
                if (oSplitApp && oSplitApp.getMode() === "PopoverMode") {
                    oSplitApp.hideMaster();
                }
            } else {
                console.warn("Elemento de navegación sin clave definida.");
            }
        }
    });
});