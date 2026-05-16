// Quick smoke test do cmedParser contra top apresentações do corpus.
// Rodar: NODE_PATH=functions/node_modules node scripts/test_parser.cjs

const { parsePresentation } = require('../functions/cmedParser.js');

const samples = [
    // Ondansetron ODT — casos de regressão (bug: form_base = Aerossol/Spray)
    '4 Mg Com Orodisp CT BL X 10',
    '8 Mg Com Orodisp CT BL X 6',
    '4 Mg Aer Orodisp CT BL X 10',    // token order bug simulado
    '4 Mg Spr Orodisp CT BL X 10',    // token order bug simulado
    '4 Mg Orodisp CT BL X 10',         // sem COM explícito
    '10 mg Com Rev CT BL AL AL X 30',
    '20 mg Com Rev CT BL AL AL X 30',
    '25 mg Com CT BL AL Plas Trans X 30',
    '10 mg Com Rev CT BL AL Plas Pvc/pvdc Trans X 30',
    '5 mg Com Rev CT BL AL Plas Trans X 30',
    '100 mg Com CT BL AL Plas Trans X 30',
    '40 mg Com Rev Lib Retard CT BL AL AL X 28',
    '5 Mg/ml Sol Dil Inj CT FR AMP Vd Trans X 1 mL',
    '20 mg Cap Dura CT BL AL Plas Trans X 30',
    '75 mg Cap Dura CT BL AL Plas Pvc Trans X 30',
    '4,9 Mg/ml Sol Infus IV Cx 60 FA Plas Trans Sist Fech X 100 mL',
    '500 mg Cap Dura CT BL AL Plas Trans X 21',
    '10 mg Com Rev CT BL Al/al X 30',
    '10 mg/g Crem Derm CT BG AL X 30 g',
    '50 mg/g Pom Derm CT BG AL X 30 g',
    'Sol Aa + Sol Glic + Emu Lip Infus Cx 5 Bols Plas Pp Trans Trip Sist Fech X 1250 mL',
];

let totalConfidence = 0;
let totalUnknownTokens = 0;
for (const s of samples) {
    const p = parsePresentation(s);
    totalConfidence += p.extraction.confidence;
    totalUnknownTokens += p._unknown_tokens.length;

    console.log('━'.repeat(80));
    console.log(`📝 ${s}`);
    console.log(`   form_base:      ${p.form_base || '∅'}`);
    console.log(`   form_modifiers: ${p.form_modifiers.join(', ') || '∅'}`);
    console.log(`   route:          ${p.implicit_route || '∅'}${p.route_source === 'default_by_form' ? '*' : ''}`);
    if (p.specific_routes.length) console.log(`   specific:       ${p.specific_routes.join(', ')}`);
    console.log(`   outer:          ${p.packaging.outer || '∅'}`);
    console.log(`   primary:        ${p.packaging.primary || '∅'}`);
    console.log(`   material:       ${p.packaging.material || '∅'}${p.packaging.material_secondary ? ' + ' + p.packaging.material_secondary : ''}${p.packaging.material_compound ? ' [compound: ' + p.packaging.material_compound + ']' : ''}`);
    console.log(`   color:          ${p.container_color || '∅'}`);
    console.log(`   unit_volume:    ${p.unit_volume ? p.unit_volume.value + ' ' + p.unit_volume.unit : '∅'}`);
    console.log(`   unit_quantity:  ${p.unit_quantity ? p.unit_quantity.value + ' ' + p.unit_quantity.unit : '∅'}`);
    console.log(`   accessories:    ${p.accessories.join(', ') || '∅'}`);
    console.log(`   flags:          photo=${p.flags.photosensitive} prep=${p.flags.requires_preparation} single=${p.flags.single_dose}`);
    console.log(`   confidence:     ${(p.extraction.confidence * 100).toFixed(0)}%`);
    if (p._unknown_tokens.length) console.log(`   ⚠ unknown:      ${p._unknown_tokens.join(', ')}`);
}

console.log('━'.repeat(80));
console.log(`\n📊 Resumo: ${samples.length} amostras`);
console.log(`   Confidence média: ${((totalConfidence / samples.length) * 100).toFixed(1)}%`);
console.log(`   Total unknown tokens: ${totalUnknownTokens}`);
