// Codebase "bulas": funções do lote de links de bulas da Anvisa.
// Fica separado de functions/ para poder ser publicado sem os segredos da Certillion
// (firebase deploy --only functions:bulas).
const { initializeApp } = require("firebase-admin/app");
initializeApp();

const { bulaBatchLinksDaily, runBulaBatchLinks } = require("./bulaBatchLinks.js");

exports.bulaBatchLinksDaily = bulaBatchLinksDaily;
exports.runBulaBatchLinks   = runBulaBatchLinks;
