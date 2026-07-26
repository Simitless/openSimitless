export const CurrenciesConfig = {  // import { CurrenciesConfig } from '/imports/tools/currenciesConfig.js';
  currencies: [
    {
    	code: "eur",
    	name: "currency_eur",
    	symbol: "€",
    	format: function (price, precision = 2) {
        return new Intl.NumberFormat(Locale.currentUserLocale(), { style: 'currency', currency: 'EUR' }).format(price);
    	},
    },
    {
    	code: "usd",
    	name: "currency_usd",
    	symbol: "$",
    	format: function (price, precision = 2) {
        return new Intl.NumberFormat(Locale.currentUserLocale(), { style: 'currency', currency: 'USD' }).format(price);
    	},
    },
    {
    	code: "gbp",
    	name: "currency_gbp",
    	symbol: "£",
    	format: function (price, precision = 2) {
        return new Intl.NumberFormat(Locale.currentUserLocale(), { style: 'currency', currency: 'GBP' }).format(price);
    	},
    }
	],
	getCurrency: function (code) {
		if (code) {
			return _.findWhere(this.currencies, { code: code });
		}
	},
	getCurrencyName: function (code) {
		if (code) {
			return _.findWhere(this.currencies, { code: code }).name;
		}
	},
	getCurrencySymbol: function (code) {
		if (code) {
			return _.findWhere(this.currencies, { code: code }).symbol;
		}
	},
  defaultCurrency: function(lang = Locale.currentUserLocale()){
    // TODO make that more generic for new languages / maybe can get location from geo-from-ip (only on server side for now) and deduce currency
    switch (lang) {
      case "en-GB": return 'gbp';
      case "de":
      case "en-EU":
      case "fr": return 'eur';
      case "en-US":
      default: return 'usd';
    }
  },
  ensureCurrency: function(cy){ //CurrenciesConfig.ensureCurrency
    return !!~CurrenciesConfig.keys.indexOf(cy) && cy || CurrenciesConfig.defaultCurrency();
  }
};

CurrenciesConfig.keys = CurrenciesConfig.currencies.map(c=>c.code);

if(Meteor.isClient){
  Template.registerHelper("CurrenciesConfig", function(){
    return CurrenciesConfig;
  });
}
