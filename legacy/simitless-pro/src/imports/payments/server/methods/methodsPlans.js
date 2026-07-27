import { Meteor } from 'meteor/meteor';
import stripe from '/imports/payments/server/stripe.js';
import { Quotas } from '/imports/tools/quotas/';
import { VATrates } from '/imports/tools/VATRates.js';

async function rebuildPlans(){
  // only get active products and plans, allows managing pricing centraly from stripe dashboard, the server refreshes prices on every restart
  const stripeProducts = (await stripe.products.list({active: true, limit: 1000})).data;
  const stripePlans = (await stripe.plans.list({active: true, limit: 1000})).data;
  // console.log("stripe products", stripeProducts);

  if(stripeProducts && stripeProducts.length && stripePlans && stripePlans.length){
    const tieredProducts = [];
    for (let i = 0; i < stripeProducts.length; i++) {
      const product = stripeProducts[i];
      // process tiered plans for calculation
      if('quotatype' in product.metadata){
        const plans = [];
        for (let j = 0; j < stripePlans.length; j++) {
          const plan = stripePlans[j];
          if(product.id == plan.product){
            const tiers = [];
            for (let k = 0; k < plan.tiers.length; k++) {
              const tier = plan.tiers[k]
              tiers.push({
                amount: tier.unit_amount,
                to: tier.up_to
              })
            }
            plans.push({
              id: plan.id,
              currency: plan.currency,
              frequency: ((plan.interval == 'month')? plan.interval_count: ((plan.interval == 'year')? 12 : 1)),
              [product.metadata.quotatype+'quota']: product.metadata.quotaquantity,
              tiers,
            });
          }
        }
        tieredProducts.push({
          id: product.id,
          [product.metadata.quotatype+'quota']: product.metadata.quotaquantity,
          nameKey: (product.metadata.quotatype == 'object' && 'plan_objectquota') || (product.metadata.quotatype == 'files' && 'plan_filesquota') || (product.metadata.quotatype == 'user' && 'plan_userquota'),
          unit: product.unit_label,
          plans: plans.reverse(),
        });
      }
    }
    Quotas.plans = tieredProducts.reverse();
  }else{
    console.log("NO PLANS FETCHED FROM STRIPE", stripeProducts, stripePlans);
  }
}

async function rebuildTaxRates(){
  const stripeTaxRates = []
  // get all tax rates while there are some.
  let stripeAnswer;
  do{
    stripeAnswer = await stripe.taxRates.list({
      active: true,
      limit: 100,
      starting_after: (stripeTaxRates.length > 0 && stripeTaxRates[stripeTaxRates.length -1] && stripeTaxRates[stripeTaxRates.length -1].id) || undefined
    });
    for (let i = 0; i < stripeAnswer.data.length; i++) {
      stripeTaxRates.push(stripeAnswer.data[i]);
    }
  }while(stripeAnswer.has_more);
  console.log("Retrieved " + stripeTaxRates.length + " tax rates from Stripe");

  if(stripeTaxRates && stripeTaxRates.length){
    const taxRates = [];
    for (let i = 0; i < stripeTaxRates.length; i++) {
      const taxRate = stripeTaxRates[i];
      if(VATrates.rates[taxRate.jurisdiction]){
        VATrates.rates[taxRate.jurisdiction].id = taxRate.id;
        VATrates.rates[taxRate.jurisdiction].description = taxRate.description;
        VATrates.rates[taxRate.jurisdiction].display_name = taxRate.display_name;
        if(VATrates.rates[taxRate.jurisdiction].rate != taxRate.percentage){
          console.log(" ==> Updating VAT rate for "+ taxRate.jurisdiction + ". Rate has been changed from "+VATrates.rates[taxRate.jurisdiction].rate +" to "+ taxRate.percentage + "in the Stripe database, compared to the code.");
        }
        VATrates.rates[taxRate.jurisdiction].rate = taxRate.percentage;
        // console.log('Jurisdiction code set ('+ taxRate.jurisdiction + ', ' +VATrates.rates[taxRate.jurisdiction].id+')');
      }else{
        console.error(taxRate.jurisdiction + ' does not exist as a tax jurisdiction in stripe.');
      }
    }

    console.log(stripeTaxRates.length + " tax rates codes imported from Stripe.");
  }else{
    console.log("NO TAX RATES FETCHED FROM STRIPE", stripeTaxRates);
  }
}

// used manually to create once the tax rates on stripe and avoid manual input.
// Then they are managed on the stripe platform.
// global .createTaxRatesOnStripe = async function(){
//
//   const stripeTaxRates = (await stripe.taxRates.list(
//     {active: true, limit: 1000})
//   ).data.map((taxItem)=>{ return {
//     id: taxItem.id,
//     jurisdiction: taxItem.jurisdiction,
//     percentage: taxItem.percentage
//   }});
//
//   const jurisdictions = _.keys(VATrates.rates);
//
//   for (let i = 0; i < jurisdictions.length; i++) {
//     const key = jurisdictions[i];
//     if(! _.findWhere(stripeTaxRates, {jurisdiction: key})){
//       // compare and create missing
//       try{
//         const newRate = VATrates.rates[key];
//         if(newRate){
//           console.log("CREATE TAX RATE STRIPE", key);
//           const taxRates = await stripe.taxRates.create({
//             display_name: newRate.denomination,
//             description: newRate.name + ' - ' + ((newRate.EU_VAT)? 'EU ': '') + newRate.denomination + ' - digital services', //'VAT Germany'
//             jurisdiction: key,
//             percentage: newRate.rate,
//             inclusive: false,
//           });
//           console.log("created tax rate", taxRates);
//         }else{
//           console.log("RATE UNKNOWN", key);
//         }
//       }catch(e){
//         console.error(e);
//       }
//     }
//   }
//   rebuildTaxRates();
// }


Meteor.methods({
  rebuildPlans: async function(){
    await rebuildPlans(), //await Meteor.callAsync("rebuildPlans");
    console.log("Server plans descriptions rebuilt from stripe", Quotas.plans.length, Meteor.userId());
  },
  getQuotasPlans: function(){ //await Meteor.callAsync("getQuotasPlans");
    return Quotas.plans;
  },
  rebuildTaxRates: async function(){
    await rebuildTaxRates();
    console.log("Server Tax rates imported from stripe", Quotas.taxRates.length, Meteor.userId());
  },
});

Meteor.startup(async function(){
  console.log("rebuilding plans on start");
  await rebuildPlans();
  console.log("done rebuilding plans");
  console.log("rebuilding tax rates on start");
  await rebuildTaxRates();
  console.log("done rebuilding tax rates");
});
