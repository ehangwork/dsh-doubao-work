/** Product requirement only; neither the catalog nor a credit balance proves account eligibility. */
export function requiresSubscription(model) {
    return model.subscriptionRequired === true || /^(?:豆包|doubao)\s*2[.．]1\s*pro$/iu.test(model.name.trim());
}
//# sourceMappingURL=model-access.js.map