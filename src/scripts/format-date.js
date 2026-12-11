// Front-matter dates are parsed as midnight UTC, so format in UTC too;
// otherwise a reader west of Greenwich would see the day before.
const formatter = new Intl.DateTimeFormat("en-US", {
	year: "numeric",
	month: "long",
	day: "numeric",
	timeZone: "UTC",
});

export const formatDate = (date) => formatter.format(date);
