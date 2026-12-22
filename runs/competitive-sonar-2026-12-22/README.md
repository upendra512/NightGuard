# Final sprint gate failure · December 22

[PR CI 51106099370](https://github.com/upendra512/NightGuard/actions/runs/51106099370) passed both Node jobs on revision 28cbf5b583cc47dfce2640586841c4aa24518193. The scanner recorded that SHA at 16:14:29 UTC and QUALITY GATE STATUS: FAILED at 16:14:39 UTC. Public Sonar gate response is preserved in gate-failure.json; new-code coverage was 93.2%, security/maintainability A, reliability D.

The only open new issue was javascript:S2871 on src/receipt-audit.mjs:49, recommending a compare function for alphabetical sorting. The fix removes sorting entirely and checks the exact number and presence of required receipt keys, with a test for an extra key. The quality threshold is unchanged. This is not a live model failure.
