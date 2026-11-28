const cedula = require("./cedula");
const dpa = require("./dpa");
const fields = require("./fields");

module.exports = {
  ...cedula,
  ...dpa,
  ...fields,
};
