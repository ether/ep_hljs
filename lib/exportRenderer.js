'use strict';

const fs = require('fs');
const path = require('path');
const hljs = require('highlight.js/lib/common');
const store = require('./padLanguageStore');

const themePath = (variant) => path.join(
    __dirname, '..', 'static', 'css', 'themes',
    variant === 'dark' ? 'github-dark.css' : 'github.css',
);

// Etherpad supplies an escaped HTML fragment, including nonbreaking spaces
// for indentation. Strip formatting tags first, then decode entities once,
// so a literal tag in the original text is kept as text, not markup.
// highlight.js (or the failsoft path) escapes the decoded text for export.
const stripHtml = (s) => String(s).replace(/<[^>]*>/g, '');

const ESCAPE_MAP = {'&': '&amp;', '<': '&lt;', '>': '&gt;'};
const escapeText = (s) => String(s).replace(/[&<>]/g, (c) => ESCAPE_MAP[c]);

const renderLine = async (padId, lineContent) => {
  // entities is ESM-only; import it asynchronously to support Node 22.0.
  const {decodeHTMLStrict} = await import('entities');
  const text = decodeHTMLStrict(stripHtml(lineContent || ''));
  if (!text) return '';
  try {
    const {language, autoDetect} = await store.get(padId);
    const result = autoDetect
      ? hljs.highlightAuto(text)
      : hljs.highlight(text, {language, ignoreIllegals: true});
    return result.value;
  } catch (_e) {
    // Failsoft: never break the export.
    return escapeText(text);
  }
};

// Light theme by default for exports.
const stylesForExport = async () => fs.readFileSync(themePath('light'), 'utf8');

module.exports = {renderLine, stylesForExport};
