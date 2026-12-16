// Hypotheses for the three failing contracts, NOT part of the shipped theme.
// Tests can append these rules in memory; do not silently apply them to a release run.
export const candidateSurfaceCss = `
@media (max-width: 900px) {
  .dsh-deco-stage .dsh-vine-btn { display: none; }
}
@media (max-width: 480px) {
  .dsh-light-ui .dsh-light-panel {
    position: fixed; top: auto; bottom: auto; left: 8px; right: 8px;
    margin: 6px auto 0;
  }
}
[data-dsh-main] [role="tab"] {
  --dsk-tab-font-size: .9375rem;
  --dsk-tab-line-height: 1.333333;
}
`;
