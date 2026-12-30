import { MainRouteKey } from './NavigationShell';
import './earthbound.css';

export const plates = {
  library: {
    numeral: 'VI', world: 'Venus',
    title: 'Which line supports the claim?',
    hindi: 'एक तारे की राह',
    story: 'Under Venus, a golden thread leads back to a river keeper’s notebook. She shares one dated reading. The rest of the record stays in her hands.',
  },
  renderings: {
    numeral: 'VII', world: 'The Moon',
    title: 'How certain is the warning?',
    hindi: 'पानी के पार एक शब्द',
    story: 'Moonlight crosses the water. One reader sees “संभावना” in the warning. Another reads “certainty.” The translators pause before the message reaches the far bank.',
  },
  provenance: {
    numeral: 'VIII', world: 'Mars',
    title: 'What can we confirm?',
    hindi: 'मानवीय विवेक',
    story: 'Beneath the Aquintus eagle, a reviewer checks the river gauge. Today’s water level is a measurement. Tomorrow’s flood is still a forecast.',
  },
  quarantine: {
    numeral: 'IX', world: 'Red Hollow',
    title: 'What should we do together?',
    hindi: 'जहाँ अलग-अलग संसार एक साथ आते हैं',
    story: 'In Red Hollow, a child hears the warning in two languages. The river is still rising. Both banks can prepare while the forecast remains uncertain.',
  },
} as const;

export function landingFor(route: MainRouteKey) {
  switch (route) {
    case 'library': case 'renderings': case 'provenance': case 'quarantine':
      return plates[route];
  }
}

export type Plate = typeof plates[keyof typeof plates];

export function Earthbound({ plate }: { plate: Plate }) {
  const src = '/earthbound/' + plate.numeral.toLowerCase() + '.png';
  return (
    <header className="earthbound">
      <a href={src} target="_blank" rel="noopener noreferrer">
        <img width="1672" height="941" src={src}
          alt={`Open Earthbound ${plate.numeral} of IX. ${plate.world} and the OODA Owl above Earth. Where separate worlds come together.`} />
      </a>
      <div>
        <small>Sovereign AI · Illustrative scenario</small>
        <h2>{plate.title}</h2>
        <p lang="hi">{plate.hindi}</p>
        <p>{plate.story}</p>
      </div>
    </header>
  );
}
