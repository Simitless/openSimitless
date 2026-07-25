Meteor.startup(function() {
	setTimeout(function() {
		$("#inject-loader-wrapper").fadeOut(500, function() { $(this).remove(); });
	}, 500);
});
