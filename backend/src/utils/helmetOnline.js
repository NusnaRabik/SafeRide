// Allow two missed 10-second heartbeats.
module.exports = function helmetOnline(lastSeenAt) {
  const age = Date.now() - new Date(lastSeenAt).getTime();
  return age >= 0 && age < 30000;
};
