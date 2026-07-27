import { Locale } from '/imports/locales/';


// import {formatPercentUse, formatBalance, formatPaymentMethod} from '/imports/user/client/billing/tools/formatBilling.js';

export function formatPercentUse(curr, cquota){
  const cp  = Math.round(curr/cquota*100);
  if(cp == 0)     return "< 1%";
  else if(cp>95)  return "<span class='text-danger'>"+cp+"%</span>"
  else            return cp+"%";
};

export function formatBalance(currencyTicker, balance){
  if(!currencyTicker)
    return Locale.translate('bill_no_balance');
  else if(balance < 0)
    return '<span class="text-success">'+ new Intl.NumberFormat(Locale.currentUserLocale(), { style: 'currency', currency: currencyTicker.toUpperCase() }).format(balance/-100)+"</span>";
  else
    return '<span class="text-danger">'+ new Intl.NumberFormat(Locale.currentUserLocale(), { style: 'currency', currency: currencyTicker.toUpperCase() }).format(balance/-100)+"</span>";
};

export function formatPaymentMethod(paymentMethod){
  if(paymentMethod){
    if(paymentMethod.type == 'card'){
      return Locale.translate(
        ((new Date(paymentMethod.card.exp_year, paymentMethod.card.exp_month-1, 28).getTime() - new Date().getTime() < 2678400000)?'bill_card_num_expired':'bill_card_num_valid'),
        {brand: paymentMethod.card.brand, last4: paymentMethod.card.last4, exp_month: paymentMethod.card.exp_month, exp_year: paymentMethod.card.exp_year, address_country: paymentMethod.card.country}
      );
    }else{
      return paymentMethod.type;
    }
  }
};
