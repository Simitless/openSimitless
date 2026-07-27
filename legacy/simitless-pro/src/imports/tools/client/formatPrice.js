import { Template } from 'meteor/templating';

// import { formatPrice } from '/imports/tools/client/formatPrice.js';

export function formatPrice(currencyTicker, price, precision){
  if (!_.isNull(price) && !_.isUndefined(price)){
    if(currencyTicker){
      const p = (_.isNumber(precision))? precision: undefined; // precision var cleanup if not a number
      return new Intl.NumberFormat(Locale.currentUserLocale(), {
        style: 'currency',
        currency: currencyTicker.toUpperCase(),
        minimumFractionDigits: p,
        maximumFractionDigits: p,
      }).format(price);
    }else{
      return price;
    }
  }
}

Template.registerHelper('formatPrice', formatPrice);
