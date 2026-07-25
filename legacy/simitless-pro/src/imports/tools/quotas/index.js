import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { CurrenciesConfig } from '/imports/tools/currenciesConfig.js';
import FileTools from '/imports/tools/uploadZone/lib/fileTools.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Types } from '/imports/database/collections/types.js';
import { Applications } from '/imports/database/collections/applications.js';

//console.log("LOAD quotas/index.js");

export const Quotas = { // import { Quotas } from '/imports/tools/quotas/';
	// rebuildPlans: async function(){return await Meteor.callAsync("rebuildPlans")}, // For admins to use
	base: { // Quotas.base // free quotas
		objectquota: 1000,
		filesquota: 10 * 1024 * 1024, // 10MB
		userquota: 1,
		frequency: 1,
	},
	generateBaseValues: function({lang, options = {}}){
		return _.extend({}, {
			objectquota: Quotas.base.objectquota,
      filesquota: Quotas.base.filesquota,
      userquota: Quotas.base.userquota,
      frequency: Quotas.base.frequency,
      currency: !options.currency && CurrenciesConfig.defaultCurrency(lang || undefined),
      free: !options.free && Quotas.generateBaseFree(),
		}, options);
	},
	generateBaseFree: function(extension = {}){
		return _.clone(Quotas.base);
	},
	plans: null,
	resale: { //Quotas.resale.fee // Quotas.resale.min //Quotas.resale.minCurrency
		fee: 27, //%
		min: 2.5, //€
		minCurrency: 'eur',
		mins: [
			{ min: 2.5, currency: 'eur' },
			{ min: 3, currency: 'usd' },
			{ min: 2.2, currency: 'gbp' },
		]
	},
	services: {
		support: { eur: 40, usd: 60, gbp: 38 }, //Quotas.services.support
		setup: { eur: 139, usd: 179, gbp: 129 }, //Quotas.services.setup
	},
	frequencies: [1,3,6,12],


	// additional quotas tools
	dataQuotas: function(billing){
		return billing && billing.objectquota || Quotas.base.objectquota;
  },
	filesQuotas: function(billing){
		return billing && billing.filesquota || Quotas.base.filesquota;
  },
  sessionsQuotas: function(billing){
		return billing && billing.userquota || Quotas.base.userquota;
  },
  peakSessionsQuotas: function(billing){
		return Math.ceil(Quotas.sessionsQuotas(billing)*1.1); // 10% margin for peak
  },
	plansQuantities: function(billing){
		if(billing && billing.frequency && billing.currency){
			const plans = Quotas.getStripePlans(billing.currency, billing.frequency);
			const items = [];
			for (let i = 0; i < plans.length; i++) {
				const plan = plans[i];
				const quantity = Quotas.getPlanQuantity(plan, billing);
				if(quantity && quantity > 0){
					items.push( {
						plan: plan.id,
						quantity,
						metadata: {
							type: plan.userquota && 'user' || plan.filesquota && 'files' || plan.objectquota && 'object',
							currency: plan.currency,
							frequency: plan.frequency,
						}
					});
				}
			}
			return items;
		} else {
			return 0;
		}
	},
	ensureFrequency: function(fq){ //Quotas.ensureFrequency
		const freq = Number.parseInt(fq);
		return !!~Quotas.frequencies.indexOf(freq) && freq || 12;
	},
  estimatedCost: function(billing, undiscounted = false){
    if(billing && billing.frequency && billing.currency){
			const plans = Quotas.getStripePlans(billing.currency, billing.frequency);
			let sum = 0;
			for (let i = 0; i < plans.length; i++) {
				const plan = plans[i];
				if(plan){ // some times plans details are not loaded yet. but reactivity should refresh...
					const planQuantity = Quotas.getPlanQuantity(plan, billing);
					const tiers = (undiscounted && _.isBoolean(undiscounted))? [{amount: plan.tiers[0].amount, to: undefined}] : plan.tiers;
					sum += Quotas.applyTiers(planQuantity, tiers);
				}
				// if(plan.objectquota)
				// if(plan.filesquota) sum += Quotas.applyTiers(Quotas.getPlanQuantity(plan, billing), plan.tiers);
				// if(plan.userquota) sum += Quotas.applyTiers(Quotas.getPlanQuantity(plan, billing), plan.tiers);
			}
      return sum / 100;
    } else {
      return 0;
    }
  },
	estimatedPlansQuantities: function(billing){
		const estimatedBillingQuantities = {
			objectquota: 0,
			filesquota: 0,
			userquota: 0,
			frequency: billing && billing.frequency || 1,
			currency: billing && billing.currency || CurrenciesConfig.defaultCurrency(),
			free: Quotas.generateBaseFree(),
		};

		if(billing && billing.frequency && billing.currency){
			const plans = Quotas.getStripePlans(billing.currency, billing.frequency);
			for (let i = 0; i < plans.length; i++) {
				const plan = plans[i];
				if(plan){ // some times plans details are not loaded yet. but reactivity should refresh...
					const planQuantity = Quotas.getPlanQuantity(plan, billing);
					if(plan.objectquota) estimatedBillingQuantities.objectquota += (plan.objectquota * planQuantity) + estimatedBillingQuantities.free.objectquota;
					if(plan.filesquota) estimatedBillingQuantities.filesquota += (plan.filesquota * planQuantity) + estimatedBillingQuantities.free.filesquota;
					if(plan.userquota) estimatedBillingQuantities.userquota += (plan.userquota * planQuantity) + estimatedBillingQuantities.free.userquota;
					// console.log("estimatedCost", i, {i, plan, planQuantity});
				}
			}
		}
		return estimatedBillingQuantities;
	},
	getPlanQuantity: function(plan, billing){
		// console.log("getPlanQuantity", {plan, billing});
		if(!billing.free) billing.free = Quotas.generateBaseFree();

		if(plan.objectquota) return Math.max(0,Math.ceil((billing.objectquota - billing.free.objectquota) / plan.objectquota)); // make sure it's 0 or above
		if(plan.filesquota) return Math.max(0,Math.ceil((billing.filesquota - billing.free.filesquota) / plan.filesquota));
		if(plan.userquota) return Math.max(0, Math.ceil((billing.userquota - billing.free.userquota) / plan.userquota));
	},
	applyTiers: function(orderAmountToEstimate, tiers){ // returns the cost in cents/pence as stored in stripe
		let sum = 0;
		for (let i = 0; i < tiers.length; i++) {
			const tier = tiers[i];
			if(!tier.to || (tier.to > orderAmountToEstimate)){
				sum += (orderAmountToEstimate - ((tiers[i-1] && tiers[i-1].to) || 0)) * tier.amount;
				break;
			}else{
				sum += (tier.to - ((tiers[i-1] && tiers[i-1].to) || 0)) * tier.amount;
			}
		}
		return sum;
	},
	// getPlanObjectType: function(plan){
	// 	if(plan.objectquota) return "objectquota";
	// 	if(plan.filesquota) return "filesquota";
	// 	if(plan.userquota) return "userquota";
	// },
	getPlanObjectName: function(plan){
		if(plan.objectquota) return Locale.translate("plan_objectquota");
		if(plan.filesquota) return Locale.translate("plan_filesquota");
		if(plan.userquota) return Locale.translate("plan_userquota");
	},

  subscriptionDuration: async function(startDate){ //Quotas.subscriptionDuration(startDate)
		const moment = Meteor.isClient? (await import('/imports/tools/client/momentWithLocale.js')).default : (await import('moment')).default;
    return Math.ceil(moment.duration(moment().diff(moment(startDate))).asMonths()); //.subtract(1, 'd')correct 1 day off because apparently 5 years = 60.02 month sometimes...
  },
  nextRenewalDate: async function(startDate){ //Quotas.nextRenewalDate(startDate);
		const moment = Meteor.isClient? (await import('/imports/tools/client/momentWithLocale.js')).default : (await import('moment')).default;
    return moment(startDate).add(await Quotas.subscriptionDuration(startDate), 'months');
  },

	getStripePlans: function(currency = CurrenciesConfig.defaultCurrency(), frequency = 1){  // Quotas.getStripePlans(currency, frequency)
		return Quotas.plans.map((product)=>{
			return _.findWhere(product.plans, {currency, frequency})
		});
	},
	getStripePlan: function(id){
		return _.findWhere(Quotas.plans, {id});
	},

  //quota checking
  typeQuotaUse: function (typeId){ // returns the actual current use by one type
    const thistype = Types.findOne({ _id: typeId }, {fields: {sub: 1, quotaUse: 1, _id: 1}}); //,  {fields: {sub:1, quotaUse: 1}}
    let typeNum = 0;
    if (thistype && thistype.sub){
      for (let i = 0; i < thistype.sub.length; i++) { // then merge
        const subtype = Types.findOne({ _id: thistype.sub[i] });
        if (subtype && subtype.as) {
          if (SystemFields.canHaveAValue(subtype.as)) {
            if (thistype.quotaUse){
              typeNum += thistype.quotaUse; //TODO in the future when storing array in values, this need to be revisited to be * sizeof Array...
						}
          } else {
            typeNum += Quotas.typeQuotaUse(thistype.sub[i]);
          }
        }
      }
    }
    return typeNum;
  },
	typeTheoreticalQuotaUse: function (typeId){ // returns the additional quota use by creating one type
		const thistype = Types.findOne({ _id: typeId }); //,  {fields: {sub:1, quotaUse: 1}}
		let typeNum = 0;
		if (thistype && thistype.sub){
			for (let i = 0; i < thistype.sub.length; i++) { // then merge
				const subtype = Types.findOne({ _id: thistype.sub[i] });
				if (subtype && subtype.as) {
					if (SystemFields.canHaveAValue(subtype.as)){
							typeNum ++; //TODO in the future when storing array in values, this need to be revisited to be * sizeof Array... BUT there is no sure way to know what size the array WILL be
					} else {
						typeNum += Quotas.typeTheoreticalQuotaUse(thistype.sub[i]);
					}
				}
			}
		}
		return typeNum;
	},
  quotableSubCount(typeid) { //function returns total used quotas by org and as second result total number of "subs" which are quotable like "text"/"number"/etc
    const thistype = Types.findOne({ _id: typeid }); //,  {fields: {sub:1, quotaUse: 1}}
    let totalQuotaUsed = 0;
    let subCount = 0;
    if (thistype && thistype.sub) {
			const asList = SystemFields.inputFields().map((t) => { return t.code; });
			SimLog.findIn(asList);
      thistype.sub.map((e) => {
        const result = Types.findOne({ _id: e, as: { $in: asList} });
        if (result) subCount++;
      });
      for (let i = 0; i < thistype.sub.length; i++) { // then merge
        const subtype = Types.findOne({ _id: thistype.sub[i] });
        if (subtype && subtype.as) {
          if (SystemFields.canHaveAValue(subtype.as)) {
            if (thistype.quotaUse) {
              totalQuotaUsed += thistype.quotaUse; //TODO in the future when storing array in values, this need to be revisited to be * sizeof Array...
            }
          } else {
            totalQuotaUsed += Quotas.quotableSubCount(thistype.sub[i]).quotas;
            subCount += Quotas.quotableSubCount(thistype.sub[i]).subCount;
          }
        }
      }
    }
    return { totalQuotaUsed: totalQuotaUsed, subCount: subCount };
  },
  appQuotaUse: function (appId) {
    var app = Applications.findOne({ _id: appId }, {fields: {datatypes: 1}});
    if (app && app.datatypes && app.datatypes.length && app.datatypes.length > 0) {
      var sum = 0;
			for (let i = 0; i < app.datatypes.length; i++) {
				sum += Quotas.typeQuotaUse(app.datatypes[i]);
			}
      return sum;
    } else
      return 0;
  },
  wsQuotaUse: function (wsId) {
    const workspace = Workspaces.findOne({ _id: wsId }, {fields: {appIds: 1}});
    if (workspace && workspace.appIds && workspace.appIds.length && workspace.appIds.length > 0) {
      var sum = 0;
      for (let i = 0; i < workspace.appIds.length; i++) {
        sum += Quotas.appQuotaUse(workspace.appIds[i]);
      }
      return sum;
    } else
      return 0;
  },
	getModelEstimates: function(model, {currency = CurrenciesConfig.defaultCurrency(), noExplain = false, noPrice = false, noModel = true, noAverageUsers = false, calculateDiscount = false} = {}){
		noExplain = noExplain || !Meteor.isClient; // ensure no explantion is compiled on server as language is missing to provide explanations
    const frequency = model && model.modelQuota && model.modelQuota.frequency || 1;
    const userquota = model && model.modelQuota && model.modelQuota.simUsers || 1;
    let objectquota = 0;
    let filesquota = 0;
    let explain = (!noExplain)? Locale.translate('template_estimate_expl1', {expected: new Intl.NumberFormat(Locale.currentUserLocale(), {style: 'decimal'}).format(model.modelQuota && model.modelQuota.expUsers || 1), simultaneous: new Intl.NumberFormat(Locale.currentUserLocale(), {style: 'decimal'}).format(model.modelQuota.simUsers)}) : null;

    function recursiveTypeEstimate(typeIds, multiplier, parentType){
      const types = Types.getAll(typeIds);
      if(types && types.count && types.count() > 0){
        for (const type of types) {
          if(type.modelQuota && type.modelQuota.numRecords){
            if(!noExplain) { explain += (parentType? Locale.translate('template_estimate_expl2_parent', {num_records: type.modelQuota.numRecords, type_name: Locale.field(type, 'name', model), parent_name: Locale.field(parentType, 'name', model)}) : Locale.translate('template_estimate_expl2_noparent', {num_records: new Intl.NumberFormat(Locale.currentUserLocale(), {style: 'decimal'}).format(type.modelQuota.numRecords), type_name: Locale.field(type, 'name', model)})) }
            objectquota += (type.sub && type.sub.length || 1) * type.modelQuota.numRecords * multiplier;
            filesquota += (type.modelQuota.numRecords * (type.modelQuota.mbFilesRec || 0) * multiplier) * 1048576; // make from Bytes to MB

            // console.log("typeName", {
            //   type, multiplier,
            //   typeName, objectquota: (type.sub && type.sub.length || 1) * type.modelQuota.numRecords * multiplier,
            //   filesquota: (type.modelQuota.numRecords * (type.modelQuota.mbFilesRec || 0) * multiplier) * 1048576 // make from Bytes to MB
            // });
          }
					if(type.sub && type.sub.length > 0){
						recursiveTypeEstimate(type.sub, (type && type.modelQuota && type.modelQuota.numRecords || 1) * multiplier, type);
					}
        }
      }
    }

    if(model.datatypes && model.datatypes.length > 0) recursiveTypeEstimate(model.datatypes, 1); // start the recursive listing of types

		// console.log(" FileTools.formatFileSize(filesquota)", FileTools.formatFileSize(filesquota));
		if(!noExplain){
			if(filesquota > 0){
				explain += Locale.translate('template_estimate_expl3', {file_size: FileTools.formatFileSize(filesquota)})
			}
		}

		explain += Locale.translate('template_estimate_expl_end');
    const ret = {
      currency, frequency, objectquota, filesquota, userquota,
    };
		if(!noModel) ret.model = model;
		if(!noPrice){
			ret.price = Quotas.estimatedCost({currency, frequency, objectquota, filesquota, userquota, free: Quotas.generateBaseFree()});
			if(calculateDiscount){
				ret.fullPrice = Quotas.estimatedCost({currency, frequency, objectquota, filesquota, userquota, free: Quotas.generateBaseFree()}, /*undiscounted*/ true);
				ret.discount = 100-((ret.price/ret.fullPrice)*100);
			}
		}
		if(!noExplain) ret.explain = explain;
		if(!noAverageUsers) ret.expUsers = (model.modelQuota && (model.modelQuota.expUsers || userquota)) || 1;

		// console.log("getModelEstimates",  ret);
		return ret;
  }

};

Meteor.startup(async function loadPlans(){
	if(Meteor.isServer){
		if(!Quotas.plans){ // typically it's been loaded already, unless something changes in the future
			///imports/payments/server/methods\methodsPlans.js
			Meteor.call("rebuildPlans");
		}
	}else if(Meteor.isClient){
		Quotas.plans = await Meteor.callAsync("getQuotasPlans");
		Template.registerHelper("Quotas", function(){
			return Quotas;
		});
	}
});

if(Meteor.isDevelopment){
	if(!global.DEV) global.DEV = {};
	global.DEV.Quotas = Quotas;
}
