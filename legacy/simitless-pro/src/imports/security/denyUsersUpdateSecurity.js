import setupCollection from '/imports/database/collections/tools/setup.js';

//add security on user change of profile data (https://dweldon.silvrback.com/common-mistakes)
setupCollection(Meteor.users);
