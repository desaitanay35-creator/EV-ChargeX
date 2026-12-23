const nodemailer = require('nodemailer');
const config = require('../config');

let smtpReady = false;
let transporter = null;

if (config.smtp.user && config.smtp.password) {
  transporter = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth: {
      user: config.smtp.user,
      pass: config.smtp.password,
    },
    disableUrlAccess: true,
    disableFileAccess: true,
  });

  transporter.verify((error) => {
    if (error) {
      console.warn('SMTP transporter verification warning:', error.message);
      smtpReady = false;
    } else {
      console.log('SMTP transporter is ready to send emails.');
      smtpReady = true;
    }
  });
} else {
  console.warn('SMTP credentials not fully provided. Mail service starting in simulated/log mode.');
  smtpReady = false;
}

function getTransporter() {
  return transporter;
}

function isSmtpReady() {
  return smtpReady;
}

module.exports = {
  getTransporter,
  isSmtpReady,
};
