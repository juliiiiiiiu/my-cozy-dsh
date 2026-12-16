// QA-only counterfactual for the 441641d release, never a patch to the installed theme.
// Deliberately refuse to guess if the source anchors change. This is NOT a lint rule.
import { readCarrier } from './layout-lint-source.js';
import { candidateSurfaceCss } from '../tests/layout-surfaces.proposals.js';

export function proposedClient(released) {
  const {css, start, end} = readCarrier(released).styles[0];
  let source = released.slice(0, start) + JSON.stringify(css + '\n' + candidateSurfaceCss) + released.slice(end);
  function once(before, after) {
    const i = source.indexOf(before);
    if (i < 0 || source.indexOf(before, i + 1) >= 0) throw Error('Proposal applies only to its verified release anchor: ' + before.split('\n')[0]);
    source = source.slice(0, i) + after + source.slice(i + before.length);
  }
  // Stored sessions can leave both a hidden card and an entire hidden active
  // content tree before the current reply. Neither owns this lighting field.
  once(`var content = mainEl.querySelector('[data-conversation-content][data-content-phase="active"]');`,
       `var active = mainEl.querySelectorAll('[data-conversation-content][data-content-phase="active"]');
    var content = Array.prototype.find.call(active, function (el) { return !el.closest('[hidden]'); });`);
  // Keep the actual middle card as the owner of the light exclusion mask.
  once("var composer = mainEl.querySelector('[data-composer-card]') || mainEl.querySelector('[data-composer-seat]');",
       "var composer = mainComposer() || mainEl.querySelector('[data-composer-seat]');");
  // Only the physically exposed corner can accommodate a 32px head + 2px border.
  once('r.right - Math.max(r.left, leftBound) < HEAD_W + 2',
       'Math.min(r.right, rightBound) - Math.max(r.left, leftBound) < HEAD_W + 2');
  // The current hero already uses the shared visible-modal and inspector checks.
  // Docking describes the current card, not whether a decorative group is visible.
  // Clear stale hero/missing/zero-size anchors before visual early returns; do not
  // clear just because a real docked composer has no room for a pet or is behind a modal.
  once(`    if (!card || global || body.getAttribute('data-dsh-modal') === '1' ||
        body.getAttribute('data-dsh-rightfullscreen') === '1' ||
        card.closest('[data-conversation-content][data-content-phase="hero"]')) return hidePets();
    var r = card.getBoundingClientRect();
    if (!r.width || !r.height) return hidePets();`, `    var r = card && card.getBoundingClientRect();`);
  once('var docked = r.bottom > ih - 170 && r.top > ih * 0.45;',
       `var docked = !!(r && !global && r.width > 0 && r.height > 0 &&
      !card.closest('[data-conversation-content][data-content-phase="hero"]') &&
      r.bottom > ih - 170 && r.top > ih * 0.45);`);
  once('if (!docked) return hidePets();',
       `if (!docked || body.getAttribute('data-dsh-modal') === '1' ||
        body.getAttribute('data-dsh-rightfullscreen') === '1') return hidePets();`);
  return source;
}
