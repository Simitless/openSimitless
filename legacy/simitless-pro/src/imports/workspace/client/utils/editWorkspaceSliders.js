import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { Quotas } from '/imports/tools/quotas/';
import noUiSlider from "nouislider";
import 'nouislider/distribute/nouislider.min.css';
import './editWorkspaceSliders.html';



function findBreakPoint(breakPoints, value){ // breakPoints should be already sorted by ascending values
  for (var i = 0; i < breakPoints.length; i++) {
    if((breakPoints[i]*0.99) > value){ // 99% of the way to max value
      return breakPoints[i];
    }
  }
  return breakPoints[breakPoints.length - 1];
}

Template.editWorkspaceSliders.onRendered(function(){
  Meteor.defer(()=>{
    this.$('[data-toggle="popover"]').popover();
  });

  const datapointRanges = {
    10:     { 'min': [0], 'max': [10]  },
    100:    { 'min': [0], '40%': [10],  'max': [100] },
    10000:   { 'min': [0], '30%': [10],  '60%': [100],  'max': [10000] },
    1000000:  { 'min': [0], '20%': [10],  '40%': [100],  '70%': [10000],  'max': [1000000]  }
  }
  const datapointRangesBreakPoints = _.keys(datapointRanges);

  const datapointSlider = this.find('.noUiSlider.target_datapoints');
  noUiSlider.create(datapointSlider, {
    start: 0,
    connect: [true, false],
    step: 1,
    behaviour: 'snap',
    range: datapointRanges[10],
    pips: {
  		mode: 'steps',
  		density: 10,
      format: {
        to: function(value){
          if(value == 0) return Locale.translate('ws_slider_data_label_1k');
          else if(value == 10) return Locale.translate('ws_slider_data_label_100k');
          else if(value == 100) return Locale.translate('ws_slider_data_label_1m');
          else if(value == 10000) return Locale.translate('ws_slider_data_label_100m');
          else if(value == 1000000) return Locale.translate('ws_slider_data_label_10b');
          else return '';
        }
      }
  	}
  });
  //add event data
  datapointSlider.noUiSlider.on('change', (values, handle) => {
    const newPlan = this.data.newPlan.get();
    this.data.newPlan.setInObject({objectquota: (Math.ceil(values[handle])*this.data.planUnits.objectquota) + newPlan.free.objectquota});
  });
  // set data when it changes
  this.autorun(()=>{
    const newPlan = this.data.newPlan.get();
    const newValue = (newPlan.objectquota - newPlan.free.objectquota) / this.data.planUnits.objectquota;
    datapointSlider.noUiSlider.updateOptions({range: datapointRanges[findBreakPoint(datapointRangesBreakPoints, newValue)]});
    if(parseInt(datapointSlider.noUiSlider.get()) != newValue){
      datapointSlider.noUiSlider.set(newValue);
    }
  });
  // add keyboard support
  const dataPointHandle = this.find('.noUiSlider.target_datapoints .noUi-handle');
  dataPointHandle.setAttribute('tabindex', 0);
  dataPointHandle.addEventListener('click', function(){ this.focus(); });
  dataPointHandle.addEventListener('keydown', ( event )=>{
    stopEvent(event);
  	const value = Number( datapointSlider.noUiSlider.get() );
  	switch ( event.which ) {
      case 33: datapointSlider.noUiSlider.set( Math.min(value + 10, findBreakPoint(datapointRangesBreakPoints, value)) );
        break;
      case 34: datapointSlider.noUiSlider.set( Math.max(value - 10, 0) );
        break;
      case 35: datapointSlider.noUiSlider.set( findBreakPoint(datapointRangesBreakPoints, value) );
        break;
      case 36: datapointSlider.noUiSlider.set( 0 );
        break;
      case 37: datapointSlider.noUiSlider.set( Math.max(value - 1, 0) );
        break;
      case 39: datapointSlider.noUiSlider.set( Math.min(value + 1, findBreakPoint(datapointRangesBreakPoints, value)) );
        break;
  	}
  });



  const fileRanges = {
    10:     { 'min': [0], 'max': [10]  },
    100:    { 'min': [0], '40%': [10],  'max': [100] },
    1000:   { 'min': [0], '30%': [10],  '60%': [100],  'max': [1000] },
    10000:  { 'min': [0], '20%': [10],  '40%': [100],  '70%': [1000],  'max': [10000]  }
  }
  const fileRangesBreakPoints = _.keys(fileRanges);

  const fileSlider = this.find('.noUiSlider.target_files');
  noUiSlider.create(fileSlider, {
    start: 0,
    connect: [true, false],
    step: 1,
    behaviour: 'snap',
    range: fileRanges[10],
    pips: {
  		mode: 'steps',
  		density: 10,
      format: {
        to: function(value){
          if(value == 0) return Locale.translate('ws_slider_files_label_0');
          if(value == 10) return Locale.translate('ws_slider_files_label_100');
          else if(value == 100) return Locale.translate('ws_slider_files_label_1024');
          else if(value == 1000) return Locale.translate('ws_slider_files_label_10240');
          else if(value == 10000) return Locale.translate('ws_slider_files_label_102400');
          else return '';
        }
      }
  	}
  });
  //add event data
  fileSlider.noUiSlider.on('change', (values, handle)=>{
    const newPlan = this.data.newPlan.get();
    this.data.newPlan.setInObject({filesquota: (Math.ceil(values[handle]) * this.data.planUnits.filesquota) + newPlan.free.filesquota});
  });
  // set data when it changes
  this.autorun(()=>{
    const newPlan = this.data.newPlan.get();
    const newValue = (newPlan.filesquota - newPlan.free.filesquota) / this.data.planUnits.filesquota;
    fileSlider.noUiSlider.updateOptions({range: fileRanges[findBreakPoint(fileRangesBreakPoints, newValue)]});
    if(parseInt(fileSlider.noUiSlider.get()) != newValue){
      fileSlider.noUiSlider.set(newValue);
    }
  });
  // add keyboard support
  const fileHandle = this.find('.noUiSlider.target_files .noUi-handle');
  fileHandle.setAttribute('tabindex', 0);
  fileHandle.addEventListener('click', function(){ this.focus(); });
  fileHandle.addEventListener('keydown', ( event )=>{
    stopEvent(event);
  	const value = Number( fileSlider.noUiSlider.get() );
  	switch ( event.which ) {
      case 33: fileSlider.noUiSlider.set( Math.min(value + 10, findBreakPoint(fileRangesBreakPoints, value)) );
        break;
      case 34: fileSlider.noUiSlider.set( Math.max(value - 10, 0) );
        break;
      case 35: fileSlider.noUiSlider.set( findBreakPoint(fileRangesBreakPoints, value) );
        break;
      case 36: fileSlider.noUiSlider.set( 0 );
        break;
      case 37: fileSlider.noUiSlider.set( Math.max(value - 1, 0) );
        break;
      case 39: fileSlider.noUiSlider.set( Math.min(value + 1, findBreakPoint(fileRangesBreakPoints, value)) );
        break;
  	}
  });


  const sessionsRanges = {
    10:     { 'min': [0], 'max': [10]  },
    100:    { 'min': [0], '40%': [10],  'max': [100] },
    1000:   { 'min': [0], '30%': [10],  '60%': [100],  'max': [1000] },
    10000:  { 'min': [0], '20%': [10],  '40%': [100],  '70%': [1000],  'max': [10000]  }
  }
  const sessionsRangesBreakPoints = _.keys(sessionsRanges);

  const sessionsSlider = this.find('.noUiSlider.target_sessions');
  noUiSlider.create(sessionsSlider, {
    start: 0,
    connect: [true, false],
    step: 1,
    behaviour: 'snap',
    range: sessionsRanges[10],
    pips: {
  		mode: 'steps',
  		density: 10,
      format: {
        to: function(value){
          if(value == 0) return Locale.translate('ws_slider_sessions_label_0');
          else if(value == 10) return Locale.translate('ws_slider_sessions_label_10');
          else if(value == 100) return Locale.translate('ws_slider_sessions_label_100');
          else if(value == 1000) return Locale.translate('ws_slider_sessions_label_1000');
          else if(value == 10000) return Locale.translate('ws_slider_sessions_label_10000');
          else return '';
        },
      }
  	}
  });
  //add event data
  sessionsSlider.noUiSlider.on('change', (values, handle)=>{
    const newPlan = this.data.newPlan.get();
    const newQuota = (Math.ceil(values[handle]) * this.data.planUnits.userquota) + newPlan.free.userquota;
    this.data.newPlan.setInObject({
      userquota: newQuota,
      expUsers: newQuota * 2
    });
  });
  // set data when it changes
  this.autorun(()=>{
    const newPlan = this.data.newPlan.get();
    const newValue = (newPlan.userquota - newPlan.free.userquota) / this.data.planUnits.userquota;
    sessionsSlider.noUiSlider.updateOptions({range: sessionsRanges[findBreakPoint(sessionsRangesBreakPoints, newValue)]});
    if(parseInt(sessionsSlider.noUiSlider.get()) != newValue){
      sessionsSlider.noUiSlider.set(newValue);
    }
  });
  // add keyboard support
  const sessionsHandle = this.find('.noUiSlider.target_sessions .noUi-handle');
  sessionsHandle.setAttribute('tabindex', 0);
  sessionsHandle.addEventListener('click', function(){ this.focus(); });
  sessionsHandle.addEventListener('keydown', ( event )=>{
    stopEvent(event);
  	const value = Number( sessionsSlider.noUiSlider.get() );
  	switch ( event.which ) {
      case 33: sessionsSlider.noUiSlider.set( Math.min(value + 10, findBreakPoint(sessionsRangesBreakPoints, value)) );
        break;
      case 34: sessionsSlider.noUiSlider.set( Math.max(value - 10, 0) );
        break;
      case 35: sessionsSlider.noUiSlider.set( findBreakPoint(sessionsRangesBreakPoints, value) );
  			break;
      case 36: sessionsSlider.noUiSlider.set( 0 );
        break;
      case 37: sessionsSlider.noUiSlider.set( Math.max(value - 1, 0) );
  			break;
  		case 39: sessionsSlider.noUiSlider.set( Math.min(value + 1, findBreakPoint(sessionsRangesBreakPoints, value)) );
  			break;
  	}
  });

  // now that everything is built, set the initial value as it gets erased by creating sliders
  const bill = (this.data.workspace && _.clone((this.data.workspace.newBilling)? this.data.workspace.newBilling: this.data.workspace.billing)) || Quotas.generateBaseValues({lang: (this.data.workspace && this.data.workspace.lang) || Locale.getLanguage()});
  this.data.newPlan.setInObject({
    objectquota: bill.objectquota || this.data.newPlan.curValue.objectquota,
    filesquota: bill.filesquota || this.data.newPlan.curValue.filesquota,
    userquota: bill.userquota || this.data.newPlan.curValue.userquota,
    currency: bill.currency || this.data.newPlan.curValue.currency,
    frequency: bill.frequency || this.data.newPlan.curValue.frequency,
    free: bill.free || this.data.newPlan.curValue.free,
  });

  // in case the url was provided with more information towards future needs, check for that
  // add mechanism to suggest new quotas
  if(Router.getQueryParam("objectquota")){ // in "10k" so 1b = 100000
    this.data.newPlan.setInObject({objectquota: Math.ceil(Router.getQueryParam("objectquota")/this.data.planUnits.objectquota)*this.data.planUnits.objectquota});
  }
  if(Router.getQueryParam("filesquota")){
    this.data.newPlan.setInObject({filesquota: Math.ceil(Router.getQueryParam("filesquota")/this.data.planUnits.filesquota)*this.data.planUnits.filesquota});
  }
  if(Router.getQueryParam("userquota")){
    this.data.newPlan.setInObject({userquota: Math.ceil(Router.getQueryParam("userquota")/this.data.planUnits.filesquota)*this.data.planUnits.filesquota});
  }
});
