/**
 * Jeff's House Rules Module for Starfinder RPG
 *
 * House rules and optional modifications.
 */

const MODULE_ID = "jeffs-house-rules";

/**
 * Register module settings
 */
Hooks.once("init", () => {
    // Add CR to NPC Initiative setting
    game.settings.register(MODULE_ID, "addCRToInitiative", {
        name: "JEFFS_HOUSE_RULES.Settings.AddCRToInitiative.Name",
        hint: "JEFFS_HOUSE_RULES.Settings.AddCRToInitiative.Hint",
        scope: "world",
        config: true,
        type: Boolean,
        default: false
    });

    console.log("Jeff's House Rules | Module initialized");
});

/**
 * Hook into initiative rolls to add CR for NPCs
 */
Hooks.once("ready", () => {
    if (game.system.id !== "sfrpg") {
        console.warn("Jeff's House Rules | This module is designed for the Starfinder RPG system.");
        return;
    }

    // Store reference to original method
    const originalGetInitiativeRoll = CONFIG.Combat.documentClass.prototype._getInitiativeRoll;

    // Replace _getInitiativeRoll to inject CR into the parts array
    CONFIG.Combat.documentClass.prototype._getInitiativeRoll = async function(combatant) {
        // Import the required classes from the sfrpg system
        const RollContext = game.sfrpg.rolls.RollContext;
        const DiceSFRPG = game.sfrpg.dice;

        const rollContext = RollContext.createActorRollContext(combatant.actor, {actorKey: "combatant"});
        const parts = [];

        if (this.getCombatType() === "starship") {
            parts.push("@pilot.skills.pil.mod");
            if (!combatant.actor.system.crew.useNPCCrew) {
                rollContext.addContext("ship", combatant.actor);
                parts.push("@ship.attributes.pilotingBonus.value");
            }
            rollContext.setMainContext("pilot");
        } else {
            parts.push("@combatant.attributes.init.total");

            // Jeff's House Rules: Add CR to NPC initiative
            const addCR = game.settings.get(MODULE_ID, "addCRToInitiative");
            if (addCR && combatant?.actor) {
                const actor = combatant.actor;
                const isNPC = actor.type === "npc" || actor.type === "npc2";

                if (isNPC) {
                    const cr = actor.system?.details?.cr ?? 0;
                    const crValue = parseCR(cr);

                    if (crValue > 0) {
                        // Add CR as a labeled part (using Foundry roll flavor syntax)
                        parts.push(`${crValue}[CR]`);
                        console.log(`Jeff's House Rules | Adding CR ${crValue} to ${actor.name}'s initiative`);
                    }
                }
            }

            if (game.settings.get("sfrpg", "useInitiativeTiebreaker")) {
                parts.push(combatant.actor.system.attributes.init.total / 100);
            }
        }

        const rollResult = await DiceSFRPG.createRoll({
            rollContext: rollContext,
            actorContextKey: "combatant",
            parts: parts,
            event,
            rollType: "initiative",
            title: game.i18n.format("SFRPG.Rolls.InitiativeRollFull", {name: combatant.actor.name})
        });

        rollResult.roll.flags = { sfrpg: { finalFormula: rollResult.formula } };
        return rollResult.roll;
    };

    console.log("Jeff's House Rules | Initiative CR bonus hook registered");
});

/**
 * Parse CR value which might be a fraction string like "1/2" or "1/4"
 * @param {string|number} cr The CR value
 * @returns {number} The numeric CR value
 */
function parseCR(cr) {
    if (typeof cr === "number") return cr;
    if (typeof cr !== "string") return 0;

    // Handle fractions
    if (cr.includes("/")) {
        const [num, den] = cr.split("/").map(Number);
        return num / den;
    }

    return parseFloat(cr) || 0;
}
