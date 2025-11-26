sap.ui.define([
	"./BaseController",
	"sap/m/MessageBox",
	"sap/m/Dialog",
	"sap/m/Button",
	"sap/m/Text",
	"sap/m/VBox",
	"sap/ui/core/Icon"
], function (BaseController, MessageBox, Dialog, Button, Text, VBox, Icon) {
	"use strict";

	return BaseController.extend("com.my.users.controller.Main", {
		onInit: function () {
			this._birthdayCelebrationShown = false;
			this._initBirthdayCelebration();
		},

		onExit: function () {
			this._stopConfetti();
			if (this._birthdayDialog) {
				this._birthdayDialog.destroy();
				this._birthdayDialog = null;
			}
		},

		sayHello: function () {
			MessageBox.show("Hello World!");
		},

		_initBirthdayCelebration: function () {
			var that = this;
			this._fetchBirthdayDate()
				.then(function (sBirthday) {
					if (that._birthdayCelebrationShown) {
						return;
					}
					if (that._isBirthdayToday(sBirthday)) {
						that._birthdayCelebrationShown = true;
						that._showBirthdayCelebration();
					}
				})
				.catch(function (error) {
					console.warn("No fue posible verificar el cumpleaños:", error);
				});
		},

		_fetchBirthdayDate: function () {
			return new Promise(function (resolve) {
				var sBirthday = "";
				if (typeof window !== "undefined" && window.__env && window.__env.VITE_GLOBAL_BIRTHDAY) {
					sBirthday = window.__env.VITE_GLOBAL_BIRTHDAY;
				}
				resolve(sBirthday);
			});
		},

		_isBirthdayToday: function (sValue) {
			var oParsed = this._parseBirthdayString(sValue);
			if (!oParsed) {
				return false;
			}
			var oToday = new Date();
			var iTodayMonth = oToday.getMonth() + 1;
			var iTodayDay = oToday.getDate();
			return iTodayMonth === oParsed.month && iTodayDay === oParsed.day;
		},

		_parseBirthdayString: function (sValue) {
			if (!sValue) {
				return null;
			}
			var oMatch = /^\s*(\d{4})-(\d{2})-(\d{2})\s*$/.exec(String(sValue));
			if (!oMatch) {
				return null;
			}
			var iMonth = parseInt(oMatch[2], 10);
			var iDay = parseInt(oMatch[3], 10);
			if (Number.isNaN(iMonth) || Number.isNaN(iDay) || iMonth < 1 || iMonth > 12 || iDay < 1 || iDay > 31) {
				return null;
			}
			return {
				month: iMonth,
				day: iDay
			};
		},

		_showBirthdayCelebration: function () {
			if (!this._birthdayDialog) {
				var oIcon = new Icon({
					src: "sap-icon://heart",
					size: "4rem",
					color: "#d142f5"
				});
				var oMessage = new Text({
					text: "Hoy es un dia muy especial.\nEsperamos que tengas un dia increible lleno de alegria!",
					textAlign: "Center",
					wrapping: true
				});
				var oLayout = new VBox({
					alignItems: "Center",
					justifyContent: "Center",
					width: "100%",
					items: [oIcon, oMessage]
				});

				this._birthdayDialog = new Dialog({
					title: "Feliz cumpleaños",
					type: "Message",
					contentWidth: "24rem",
					content: [oLayout],
					beginButton: new Button({
						text: "Gracias",
						type: "Emphasized",
						press: function () {
							this._stopConfetti();
							this._birthdayDialog.close();
						}.bind(this)
					}),
					afterClose: function () {
						this._stopConfetti();
					}.bind(this)
				});

				this.getView().addDependent(this._birthdayDialog);
			}

			if (!this._birthdayDialog.isOpen()) {
				this._birthdayDialog.open();
			}

			this._startConfetti();
		},

		_startConfetti: function () {
			if (typeof window === "undefined" || typeof window.confetti !== "function") {
				console.warn("Biblioteca de confeti no disponible.");
				return;
			}

			this._stopConfetti();

			var that = this;

			var fnShoot = function () {
				window.confetti({
					particleCount: 360,
					spread: 255,
					scalar: 2.6,
					origin: { y: 0.3 }
				});
			};

			fnShoot();
			this._confettiInterval = window.setInterval(fnShoot, 1200);
			this._confettiTimeout = window.setTimeout(function () {
				that._stopConfetti();
			}, 6000);
		},

		_stopConfetti: function () {
			var oWindow = typeof window !== "undefined" ? window : null;
			if (oWindow && this._confettiInterval) {
				oWindow.clearInterval(this._confettiInterval);
				this._confettiInterval = null;
			}
			if (oWindow && this._confettiTimeout) {
				oWindow.clearTimeout(this._confettiTimeout);
				this._confettiTimeout = null;
			}
			if (oWindow && oWindow.confetti && typeof oWindow.confetti.reset === "function") {
				oWindow.confetti.reset();
			}
		}
	});
});
