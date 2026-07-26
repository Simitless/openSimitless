export const RegexpValidate = { // import { RegexpValidate } from '/imports/tools/regexpValidate.js';
	regex: {
		email: /^[a-zA-Z0-9.!#$%&’*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*$/,
		//([\w\.\-_]+)?\w+@[\w-_]+(\.\w+){1,}/,
		name: /^[^0-9_!¡÷?¿/\\+=@#$%ˆ^"&*(){}|~<>;:[\]]+$/, // inspired from https://stackoverflow.com/questions/43062328/how-to-make-javascripts-test-return-false-if-at-least-one-of-the-forbidden-char
		number: /^[-+]*[0-9\ ]*(\,|\.|)?[0-9\ ]*[eE]?[-+]*[0-9]*$/,
		urlid: /^\s*$/,
		username: /([a-z0-9]){5,}/,
		password: /(?=.*\d)(?=.*[a-z])(?=.*[A-Z]).{6,}/,
		locale: /^[a-z]{2,3}(?:-[a-zA-Z]{4})?(?:-[A-Z]{2,3})?$/,   //from http://stackoverflow.com/questions/3962543/how-can-i-validate-a-culture-code-with-a-regular-expression/3962783#3962783
	},
	pattern: {/* built by function bellow*/}
};

// map each regex to a function to test such as: RegexpValidate.email(email);
_.each(_.keys(RegexpValidate.regex), function (key) {
	RegexpValidate[key] = (value) => {
		return RegexpValidate.regex[key].test(value);
	};
	const str = RegexpValidate.regex[key].toString();
	RegexpValidate.pattern[key] = str.substr(1,str.length-2);
});


if(Meteor.isClient){
	import { Template } from 'meteor/templating';

	Template.registerHelper("RegexpValidate", function(){
		return RegexpValidate;
	});
}
