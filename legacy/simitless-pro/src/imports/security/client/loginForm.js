import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
// import '/imports/security/accounts/client/templates.js';
import { RegexpValidate } from '/imports/tools/regexpValidate.js';
import { Accounts } from '/imports/security/accounts/client/enhancedAccounts.js';
import rwindow from '/imports/tools/client/rwindow.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './loginForm.html';
import './loginForm.css';

Template.loginForm.onCreated(function(){
  this.showPassword = new ReactiveVar(false);
  this.nameFeedback = new ReactiveVar('');
  this.emailFeedback = new ReactiveVar('');
  this.passwordFeedback = new ReactiveVar('');

  if(!Router.getQueryParam('ls')){
    Router.setQueryParam({ls: this.data.ls || this.data.state || 'sign-in'}); // sign-in,create-account,forgot-password
  }

  this.resetFormAfter=()=>{
    Meteor.setTimeout(()=>{
      this.nameFeedback.set('');
      this.emailFeedback.set('');
      this.passwordFeedback.set('');
    }, 15000);
  }

  // Subscribes to extended user data (to get the list of registered services...)
  this.subscribe("userRegisteredServices");
});


 function loginWithPassword(email, password, template){
   Meteor.loginWithPassword({email: email}, password, async function(error) {
     if (error && error.error == 403){
       console.log("error returned", error);
       const {default: toastr} = await import('/imports/tools/client/toastr.js');
       toastr.error(Locale.translate('accounts_error_loginForbidden'));
     }else if(!error || error.error == Accounts.LoginCancelledError.numericError) { // when logging, the guest account and logged account are being merged and it generates an error
       console.log("login successful, routing to template", {template, error});
       // route after login
       if(template.data.close && _.isFunction(template.data.close)){
         // this is a popup
         template.data.close();
         Accounts.popup = null;
         // if(Router.getParam('appUrlId')) location.reload(); // not all the security checks seem to reactively update, force refresh
       }else if(Router.getRouteName() == 'notFound'){
         Router.go('/welcome'); // if current route is 'notFound' (404) redirect home
       }else{
         Router.setQueryParam({ls: null, nn: null}); // reactivity will remove the popup
         // if(Router.getParam('appUrlId')) location.reload(); // not all the security checks seem to reactively update, force refresh
       }
     }else{
       processError(error, 476)
     }
   });
 }

Template.loginForm.events({
  'mousedown .event_showPassword, touchstart .event_showPassword': function(event, template){
    stopEvent(event, template, this);
    template.showPassword.set(true);
  },
  'mouseup .event_showPassword, touchend .event_showPassword': function(event, template){
    stopEvent(event, template, this);
    template.showPassword.set(false);
  },
  'click/dblclick/focus/blur/change/mouseenter/mouseleave/keydown/keypress/keyup .event_showPassword': function(event, template){ // avoid clicks dismissing the popup
    stopEvent(event, template, this);
  },
  'click .event_socialLogin': function(event, template){
    stopEvent(event, template, this);
    const serviceName = event.currentTarget.dataset.provider;
    if(Accounts.ui) {
      if(Accounts.ui._options.requestPermissions[serviceName]) {
        options.requestPermissions = Accounts.ui._options.requestPermissions[serviceName];
      }
      if(Accounts.ui._options.requestOfflineToken[serviceName]) {
        options.requestOfflineToken = Accounts.ui._options.requestOfflineToken[serviceName];
      }
    }
    // console.log("loginWith" + s.capitalize(serviceName));
    // Meteor["loginWith" + s.capitalize(serviceName)]({ loginStyle: "popup" }, function(err) {
    //   if(err && err instanceof Accounts.LoginCancelledError) {
    //       // do nothing
    //   // }else if(err && err instanceof ServiceConfiguration.ConfigError) {
    //   //   if (Accounts._loginButtonsSession)
    //   //     return Accounts._loginButtonsSession.configureService(serviceName);
    //   }
    // });
  },
  'click .event_toggleForgotPassword': function(event, template){
    stopEvent(event, template, this);
    if(Router.getQueryParam('ls') != 'forgot-password'){
      Router.setQueryParam({ls: 'forgot-password'});
      template.emailFeedback.set(Locale.translate('accounts_input_email_to_recover'));
    }else{
      Router.setQueryParam({ls: 'sign-in'});
      template.nameFeedback.set('');
      template.emailFeedback.set('');
    }

    Meteor.defer(()=>{
      const emailField = template.find('#email');
      emailField && emailField.focus();
    });
  },
  'click .event_toggleCreateAccount': function(event, template){
    stopEvent(event, template, this);
    if(Router.getQueryParam('ls') != 'sign-up'){
      Router.setQueryParam({ls: 'sign-up'});
      Meteor.defer(()=>{
        const nameField = template.find('#name');
        nameField && nameField.focus();
      });
    }else{
      Router.setQueryParam({ls: 'sign-in'});
      Meteor.defer(()=>{
        const emailField = template.find('#email');
        emailField && emailField.focus();
      });
    }
    template.nameFeedback.set('');
    template.emailFeedback.set('');
  },
  'click .event_cancelAccountCreating': function(event, template){
    stopEvent(event, template, this);
    if(template.data.close && _.isFunction(template.data.close)){
      // this is a popup
      template.data.close();
      Accounts.popup = null;
    }
    Router.setQueryParam({cl: null, ls: null});
  },
  'submit .event_login': function(event, template){
    stopEvent(event, template, this);
    // console.log("EVENT", Router.getQueryParam('ls'), {event, template});
    const button = template.$('.event_login button[type="submit"]');
    const prevButtonContent = deactivatebutton(button);

    const state = Router.getQueryParam('ls');
    if(state === "forgot-password"){
      if(event.target.email.value && RegexpValidate.email(event.target.email.value)){
        //send email password forgotten
        Accounts.forgotPassword({
          email: event.target.email.value
        }, async (error)=>{
          // mask user not found errors for security reasons  //TODO prevent server from sending the specific error in the first place
          if (!error || error && (error.reason === "User not found" || error.reason === "Incorrect password")) {
            const {default: toastr} = await import('/imports/tools/client/toastr.js');
            toastr.success(Locale.translate('accounts_info_emailSent'));
            template.$('input#email').val('');
          }else{
            processError(error, 475);
          }
          Router.setQueryParam({ls: 'sign-in'});
          // reset UI
          reactivatebutton(button, prevButtonContent);
        });
      }else{
        // reset UI
        reactivatebutton(button, prevButtonContent);
      }
    }else if (state === "sign-up") {
      const email = event.target.email.value;
      const password = event.target.password.value;
      const options = {
        email, password: Accounts._hashPassword(password),
        lang: event.target.signUpLang.value,
        name: event.target.name.value
      };
      const employer = Router.getQueryParam('employer');  if(employer) options.employer = employer;
      const position = Router.getQueryParam('position');  if(position) options.position = position;

      Meteor.call("createUserOnServer", options, async (error, result)=>{
        if(!error || error.reason === "Email already exists."){
          loginWithPassword(email, password, template);
          if(error){
            const {default: toastr} = await import('/imports/tools/client/toastr.js');
            toastr.warning(Locale.translate('accounts_error_alreadyExist'));
            reactivatebutton(button, prevButtonContent);
          }else{
            Router.setQueryParam({ls: null});
          }
        }else{
          processError(error, 477);
        }
        // reset UI
        reactivatebutton(button, prevButtonContent);
      });
    }else if (state === "sign-in") {
      loginWithPassword(event.target.email.value, event.target.password.value, template);
      // reset UI
      reactivatebutton(button, prevButtonContent);
    }
  },
});

Template.loginForm.onRendered(function(){
  console.log("loginForm", this);
  // focus on the first field
  Meteor.setTimeout(()=>{
    let focusSet = false;
    // if a prospect arrived here, pre-fill email
    const prospectEmail = Router.getQueryParam('pe');
    if(!_.isEmpty(prospectEmail)){
      Router.setQueryParam({ls: 'sign-up'}); // prospects sign up by default rather than sign in
      this.$('#email').val(prospectEmail);
    }else{ // else, if an email is provided in url, pre-fill
      const email = Router.getQueryParam('email') || Router.getQueryParam('e');
      if(!_.isEmpty(email)){
        this.$('#email').val(email);
      }else{
        // otherwise focus on name or email, depending on route
        if(Router.getQueryParam('ls') == 'sign-up'){
          const nameField = this.find('#name');
          nameField && nameField.focus();
        }else{
          const emailField = this.find('#email');
          emailField && emailField.focus();
        }
        focusSet = true;
      }
    }

    // check for password in url (!! not the most secure if it's bookmarked !! but a practical feature)
    const pass = Router.getQueryParam('password') || Router.getQueryParam('pass') || Router.getQueryParam('pw') || Router.getQueryParam('p');
    if(!_.isEmpty(pass)){
      this.$('#password').val(pass);
    }else{
      if(!focusSet){
        const passwordField = this.find('#password');
        passwordField && passwordField.focus();
        focusSet = true;
      }
    }

    // if nothing has been focused yet, everything is filled in, then focus on the submit button
    if(!focusSet){
      const submitButton = this.find('input[type="submit"]');
      submitButton && submitButton.focus();
    }
  }, 1000);
});

Template.loginForm.onDestroyed(function(){
  Router.setQueryParam({ls: null, pe: null, email: null, e: null, password: null, pass: null, pw: null, p: null, nn: null});
});
