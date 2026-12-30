// Tietosuojakäytäntö, suomeksi. Käännös tiedostosta privacy.en.js: samat osiot samoilla tunnisteilla,
// lohko lohkolta. Englanninkielinen teksti on ensisijainen, jos käännös poikkeaa siitä, ja se sanotaan
// myös itse tekstissä (osio changes). Kun englanninkielinen teksti muuttuu, muuta tämä samalla.
// Ylläpitäjän nimi ja yhteysosoitteet tulevat tiedostosta js/data/site-info.js, eivät täältä.
// Sovelluksen omat painikkeet ja otsikot ovat toistaiseksi englanniksi, joten ne mainitaan tässä
// siinä muodossa kuin ne näkyvät ruudulla (Sign in with Google, Settings, Stop sharing).

const PDPC = 'https://www.pdpc.gov.sg/';

/**
 * Määritelmärivit tiiviistä riveistä: ensimmäinen solu on termi, toinen sen ensimmäinen rivi ja
 * jokainen seuraava solu rivi, joka alkaa otsakkeellaan.
 * @param {string[]} labels kolmannen ja sitä seuraavien solujen otsakkeet
 * @param {string[][]} rows
 * @returns {import('../content.js').SiteBlock}
 */
const facts = (labels, rows) => ({
  type: 'defs',
  rows: rows.map(([term, first, ...more]) => ({ term, text: [sentence(first), ...more.map((cell, index) => `**${labels[index]}** ${sentence(cell)}`)] })),
});
/** Solu kokonaisena virkkeenä: se päättyy pisteeseen. */
const sentence = (text) => (/[.?!]$/.test(text) ? text : `${text}.`);

/** @type {import('../content.js').SitePage} */
export default {
  title: 'Tietosuojakäytäntö',
  intro: [
    'Tämä käytäntö kertoo, mitä henkilötietoja Trippy kerää, miksi, missä niitä säilytetään, kuka muu niitä saa ja mitä voit itse niille tehdä. Se on kirjoitettu Singaporen henkilötietojen suojaa koskevan lain (Personal Data Protection Act 2012) velvoitteiden mukaan. Kutsumme lakia jäljempänä lyhenteellä PDPA.',
    'Trippy on maksuton ja kokeellinen matkasuunnittelija, jota ylläpitää yksi ihminen eikä yritys. Se ei myy lippuja eikä varauksia eikä saa keneltäkään palkkiota. Kirjaudut Google-tilillä ja kuvailet matkan, ja tekoälymalli kirjoittaa päivä päivältä etenevän suunnitelman, jota voit muokata ja jakaa. Tässä käytännössä ”me” tarkoittaa seuraavassa osiossa nimettyä Trippyn ylläpitäjää ja ”sinä” palvelun käyttäjää.',
  ],
  sections: [
    {
      id: 'at-a-glance',
      heading: 'Lyhyesti',
      blocks: [
        {
          type: 'cards',
          items: [
            { title: 'Kirjaudut Google-tilillä', text: 'Google antaa meille sähköpostiosoitteesi, nimesi ja profiilikuvasi. Trippyllä ei ole omaa kirjautumissalasanaa, joten se ei koskaan näe eikä tallenna salasanaa, jolla kirjaudut. Ainoa poikkeus on Applen sovelluskohtainen salasana, joka Trippyllä on vain, jos päätät antaa sellaisen yhdistäessäsi iCloud-kalenterin.' },
            { title: 'Tekoälymalli kirjoittaa suunnitelmasi', text: 'Matkapyyntöön kirjoittamasi tiedot, vapaa teksti mukaan lukien, lähetetään Google Geminille Googlen palvelun maksuttomalla tasolla tai Mistralille, jos Gemini ei toimi. Maksuttomalla tasolla Google voi käyttää tietoja tuotteidensa parantamiseen ja ihmiset voivat lukea niitä tarkistustyössä, joten jätä arkaluonteiset henkilökohtaiset tiedot pois. Nimeäsi, sähköpostiosoitettasi ja passisi maata ei lähetetä.' },
            { title: 'Ei mainontaa eikä seurantaa', text: 'Trippy ei aseta evästeitä, eikä siinä ole analytiikkaa, mainontaa tai seurantapikseleitä. Emme myy henkilötietoja, eikä Trippy saa palkkiota sivustoilta, joille se linkittää.' },
            { title: 'Tilisi säilytetään Singaporessa', text: 'Tietokanta, kirjautumispalvelu ja tallennetut kuvat sijaitsevat Singaporessa. Tekoälymallit, kuvahakupalvelut sekä karttojen ja fonttien palvelimet ovat Singaporen ulkopuolella. Siirtoja käsittelevä osio kertoo, mitä se tarkoittaa.' },
            { title: 'Sinä päätät, kuka matkan näkee', text: 'Kukaan toinen käyttäjä ei näe matkaa, ennen kuin kutsut jonkun sähköpostiosoitteella tai luot jakolinkin. Voit perua kummankin milloin tahansa, ja jakolinkki lakkaa toimimasta 7 päivän kuluttua sen luomisesta. Pääkäyttäjämme voi lukea matkoja vikojen korjaamiseksi.' },
            { title: 'Voit lähteä', text: 'Voit poistaa sovelluksessa yksittäisen matkan tai kaikki matkasi. Voit poistaa tilisi itse asetuksissa (Settings) kohdassa Account painikkeella Delete my account. Kaikessa, mihin sovellus ei pysty, kirjoita tietosuojavastaavallemme.' },
          ],
        },
        { type: 'p', text: 'Yllä olevat kortit ovat tiivistelmä. Varsinainen käytäntö on alla olevissa osioissa.' },
      ],
    },
    {
      id: 'who-we-are',
      heading: 'Kuka vastaa tiedoistasi',
      blocks: [
        { type: 'p', text: 'Trippy on maksuton ja kokeellinen palvelu, jota ylläpitää yksityishenkilö eikä yritys. Ylläpidon kotimaa on {country}. Trippy ei myy lippuja eikä varauksia, ei ota vastaan maksuja eikä saa minkäänlaista palkkiota. Ylläpitäjä päättää, miksi ja miten henkilötietojasi käytetään, ja vastaa siitä PDPA:n nojalla.' },
        {
          type: 'defs',
          rows: [
            { term: 'Ylläpitäjä', text: '{operator}' },
            { term: 'Yleinen yhteysosoite', text: '{contactEmail}' },
            { term: 'Missä Trippy on', text: '{siteUrl}' },
          ],
        },
      ],
    },
    {
      id: 'data-protection-contact',
      heading: 'Tietosuojavastaavamme',
      blocks: [
        { type: 'p', text: 'Yksi henkilö vastaa siitä, että Trippy noudattaa PDPA:ta. Henkilötietojasi koskevat kysymykset, pyynnöt ja valitukset osoitetaan hänelle.' },
        { type: 'defs', rows: [{ term: 'Tietosuojavastaava', text: '{dpoEmail}' }] },
        { type: 'p', text: 'Voit myös kysyä häneltä, miten käsittelemme henkilötietoja yleensä ja miten valitukset käsitellään, ja me kerromme sen sinulle.' },
        { type: 'p', text: 'Kirjoita mieluiten siitä sähköpostiosoitteesta, jolla kirjaudut. Silloin voimme varmistaa, että pyyntö on sinun, kysymättä sinusta lisätietoja.' },
      ],
    },
    {
      id: 'what-we-collect',
      heading: 'Mitä keräämme ja miksi',
      blocks: [
        { type: 'p', text: 'Henkilötiedot päätyvät Trippyyn kolmella tavalla: Google lähettää niitä, kun kirjaudut, sinä kirjoitat niitä itse, tai selaimesi ja palvelimemme kirjaavat niitä sovelluksen toimiessa. Alla on jokainen tietoryhmä ja sen kohdalla, mistä tiedot tulevat, mihin käytämme niitä ja missä niitä säilytetään.' },
        facts(['Lähde:', 'Käyttötarkoitus:', 'Säilytys:'], [
            ['Tilin tunnistetiedot', 'Sähköpostiosoitteesi, koko nimesi, profiilikuvasi osoite, tilin tunniste ja kirjautumistunnisteet', 'Google, kun painat painiketta Sign in with Google', 'Sisäänkirjautuminen, nimesi ja kuvasi näyttäminen sovelluksessa, sen näyttäminen, millä tilillä olet kirjautuneena, ja matkakutsun yhdistäminen sähköpostiosoitteeseesi', 'Kirjautumispalvelussamme Supabasessa. Kirjautumisistunto säilytetään myös selaimessasi, jotta pysyt kirjautuneena.'],
            ['Profiili', 'Näyttönimi, kotikaupunki ja kotimaa, tieto siitä, matkustatko päätoimisesti, kotivaluutta, passin maa, matkapuhelinoperaattori ja liittymä sekä tieto siitä, onko tili tavallinen vai pääkäyttäjän tili', 'Sinä itse, profiilin täyttövaiheessa ja asetuksissa (Settings). Matkapuhelinoperaattorin ja liittymän voit antaa myös matkan sivulla. Näyttönimesi on aluksi Google-tilisi nimi. Tilin tyypin asetamme me.', 'Tervehtiminen nimellä, suunnittelu lähtöpaikastasi käsin, lukujen ja päivämäärien esitystapa, hintojen näyttäminen omassa valuutassasi, passisi mukaiset maahantulo- ja viisumiohjeet sekä oman liittymäsi verkkovierailun vertaaminen muihin tapoihin saada mobiilidataa matkalla', 'Tietokannassamme Supabasessa. Tiivistelmä säilytetään selaimessasi, jotta sovellus aukeaa nopeasti. Kun pyydät matkalle SIM- ja datavaihtoehtoja (matkan sivun kohta SIM and data), operaattori ja liittymä tallennetaan myös kyseisen matkan yhteyteen, ja matkalle kutsumasi henkilöt näkevät ne siellä.'],
            ['Näyttöasetukset', 'Näkymä, teema, liike, kieli, kellon ja lämpötilan yksiköt sekä matkasivun valinnat', 'Sovelluksessa tekemäsi valinnat', 'Sen muistaminen, miltä haluat sovelluksen näyttävän ja miten haluat sen toimivan', 'Selaimessasi. Jos asetusten synkronointi on päällä, myös profiilissasi tietokannassamme, jotta muut laitteesi näyttävät samalta.'],
            ['Matkapyyntö', 'Kohteet, päivämäärät tai vuodenaika, vapaa- ja työpäivät, matkustajien määrä, päiväbudjetti, majoitus- ja lentotoiveet, kulkutavat, kiinnostuksen kohteet ja matkustustyyli, lähtökaupunki, profiilistasi kopioitu kotikaupunki ja kotimaa sekä maat, joiden passeilla seurueesi matkustaa', 'Sinä itse, matkan suunnittelutyökalussa', 'Suunnitelman ja maahantulovaatimusten kortin kirjoittaminen', 'Selaimessasi suunnittelun ajan ja sen jälkeen tietokannassamme matkan ja jokaisen suunnitelman kirjoitusajon yhteydessä'],
            ['Varaukset, jotka päätät lisätä', 'Hotellin osoite ja sisäänkirjautumispäivä, lentojen numerot, reitit ja ajat sekä tuodussa suunnitelmassa sen mahdollisesti sisältämät varausnumerot ja varauksen hallintalinkit', 'Sinä itse, suunnittelutyökalussa tai liittämällä tuotavan suunnitelman', 'Suunnitelman rakentaminen jo tekemiesi varausten ympärille ja niiden näyttäminen matkan sivulla', 'Tietokannassamme matkan yhteydessä'],
            ['Vapaa teksti', 'Huomiot, pakolliset kohteet, vältettävät asiat, liitetyt taustatiedot ja ruokavaliot', 'Sinä itse, jos päätät kirjoittaa jotain', 'Suunnitelman muokkaaminen sopivaksi, esimerkiksi ruokavalioon sopivien ravintoloiden valinta', 'Tietokannassamme matkapyynnön yhteydessä'],
            ['Suunnitelma', 'Päivät, aktiviteetit, paikat, osoitteet, kellonajat, kulut, lennot, majoitukset, varausten muistilista ja kuvien tekijätiedot', 'Tekoälymalli, omat muokkauksesi, kutsumiesi ihmisten muokkaukset tai tuomasi suunnitelma', 'Matkasivut, etusivu, yhteenvetokortit ja PDF-vienti', 'Tietokannassamme. Viimeisimpien matkojesi kopiot säilytetään selaimessasi verkotonta käyttöä varten.'],
            ['Yhteiskäyttäjät', 'Jokaisen kutsumasi henkilön sähköpostiosoite, tieto siitä, saako hän katsoa vai muokata, ja hänen tilinsä tunniste sen jälkeen, kun hän on avannut matkan', 'Sinä itse, toisesta henkilöstä', 'Pääsyn antaminen tälle henkilölle yhteen matkaan, kun hän kirjautuu kyseisellä osoitteella', 'Tietokannassamme matkan yhteydessä'],
            ['Jakolinkit', 'Satunnainen koodi jokaiselle jakamallesi matkalle sekä tieto siitä, kuka linkin loi ja milloin', 'Syntyy, kun painat painiketta Share', 'Kuka tahansa, jolla on linkki, voi lukea matkasta karsitun kopion kirjautumatta', 'Tietokannassamme, kunnes linkki lakkaa toimimasta 7 päivän kuluttua sen luomisesta'],
            ['Kalenterilinkki', 'Satunnainen koodi, josta muodostuu yksityinen linkki matkoihisi, tieto siitä, näytetäänkö linkissä varausnumerot, ja siitä, milloin kalenterisovellus viimeksi luki sen', 'Syntyy, kun painat asetuksissa (Settings) painiketta Set up my calendar', 'Kalenterisovellus voi lukea meneillään olevat ja tulevat matkasi kirjautumatta ja pitää itsensä ajan tasalla. Sama linkki antaa Trippyn Even Realities -lasien lisäosalle myös viimeisten 14 päivän aikana päättyneiden matkojen nimet, päivämäärät ja suunnitelman sekä tiedon siitä, valitsitko celsius- vai fahrenheitasteet; lisäosa säilyttää kopion puhelimesi Even-sovelluksessa. Jos lisäät Trippy-kortin lasien Dashboardiin, myös Even-sovellus säilyttää linkin ja lähettää sen puhelimesi aikavyöhykkeen kanssa Trippylle noin 5 minuutin välein kortin hakemiseksi, myös lisäosan ollessa suljettuna. Kortissa on vain aikoja, otsikoita, paikannimiä ja vielä varaamatta olevat asiat, ei koskaan varausnumeroita. Trippy ei tallenna aikavyöhykettä. Kuka tahansa, jolla on linkki, voi lukea ne. Varausnumerot jätetään pois, ellet kytke niitä päälle.', 'Tietokannassamme, kunnes nollaat linkin tai poistat sen käytöstä'],
            ['iCloud-kalenterin yhteys', 'Apple ID -tunnuksesi sähköpostiosoite ja sovelluskohtainen salasana, jonka luot Applen sivuilla, tieto siitä, milloin hyväksyit niiden tallentamisen, iCloud-tililläsi olevan Trippy-kalenterin osoite, tieto kalenteriin kirjoitetuista tapahtumista sekä viimeisimpien yhdistämisyritystesi ajankohdat', 'Sinä, kun painat asetuksissa painiketta Connect iCloud Calendar', 'Ainoastaan matkojesi kirjoittaminen iCloud-tililläsi olevaan Trippy-nimiseen kalenteriin ja kalenterin pitäminen ajan tasalla. Sovelluskohtainen salasana ei rajoitu kalentereihin: sillä pääsee myös iCloud-sähköpostiisi ja yhteystietoihisi. Trippy käyttää sitä vain kalenteriin eikä mihinkään muuhun. Älä koskaan anna Trippylle Apple-tilisi varsinaista salasanaa.', 'Tietokannassamme. Salasana tallennetaan salattuna, eikä sitä koskaan lähetetä takaisin selaimeesi. Apple ID -tunnus ja salasana poistetaan, kun katkaiset yhteyden tai poistat tilisi. Voit myös poistaa salasanan itse osoitteessa [account.apple.com](https://account.apple.com) kohdasta Kirjautuminen ja suojaus, Sovelluskohtaiset salasanat.'],
            ['Chat-muokkaukset', 'Matkaohjelman muokkaajalle kirjoittamasi viesti, enintään 500 merkkiä, ja ne matkan päivät, joita viesti koskee', 'Sinä itse, matkan sivulla', 'Aktiviteettien muuttaminen keskustelemalla', 'Trippy ei säilytä näitä. Viesti välitetään tekoälymallille, ja vastaus palaa sivullesi. Mallin tarjoaja käsittelee viestin omien ehtojensa mukaan.'],
            ['Rastit', 'Kohdat, jotka merkitset tehdyiksi matkan valmisteluissa, varausten muistilistassa ja maahantulovaatimuksissa', 'Napautuksesi matkan sivulla', 'Sen muistaminen, mitä olet jo tehnyt', 'Vain selaimessasi. Niitä ei koskaan lähetetä palvelimillemme.'],
            ['Käyttömäärät', 'Kuinka monta chat-pyyntöä ja vaihtoehtopyyntöä tililtäsi on tehty kunakin päivänä, sekä merkintä jokaisesta suunnitelman kirjoitusajosta, sen tilasta ja mahdollisesta virheestä', 'Palvelimemme, kun käytät näitä toimintoja', 'Päivärajat, joiden ansiosta palvelu pysyy maksuttomana, ja keskeytyneen suunnitelman jatkaminen', 'Tietokannassamme'],
            ['Vianmäärityslokit', 'Virhe- ja varoitusviestit, tiedosto ja rivi, jolla vika tapahtui, tilisi tunniste, matkan tunniste, selaimesi tyyppi ja kellonaika. Epäonnistunutta hakua koskevassa varoituksessa voi olla paikan nimi tai hakusanat. Joihinkin merkintöihin kirjataan, että varauslinkki avattiin, sekä matka ja varaussivusto.', 'Selaimesi ja palvelimemme, automaattisesti', 'Vikojen etsiminen ja korjaaminen', 'Tietokannassamme enintään yhden vuoden ajan, ja niitä voi lukea vain tili, jolla on pääkäyttäjän rooli'],
            ['Ilmoituslupa', 'Tieto siitä, annoitko Trippylle luvan ilmoittaa, kun suunnitelma on valmis', 'Vastauksesi selaimen kysymykseen', 'Ilmoituksen näyttäminen kyseisellä laitteella, kun Trippy on auki välilehdessä tai taustalla', 'Vain selaimessasi. Trippy ei lähetä push-viestejä eikä tallenna lupaa palvelimilleen.'],
        ]),
        { type: 'subheading', text: 'Mitä emme kerää' },
        {
          type: 'list',
          items: [
            'Passin numeroita, henkilötunnuksia tai henkilökortin numeroita, syntymäaikoja tai maksukorttitietoja. Trippy ei koskaan kysy niitä. Passin maa on valtio, ei asiakirjan numero.',
            'Kuvia sinulta. Kuvia ei voi ladata palveluun. Palvelimemme hakevat matkojen kuvat suunnitelmassa olevien paikkojen nimien perusteella.',
            'Tarkkaa sijaintiasi. Trippyn verkkosivusto kysyy laitteeltasi, missä olet, vain yhdessä paikassa: huvipuistokohteen laitekartalla, kun olet siellä pyytänyt kävelyreittiä laitteelle. Selaimesi kysyy ensin lupasi. Kartan ollessa auki sijainti pysyy laitteellasi, paitsi että jokainen pyytämäsi kävelyreitti lähettää sen kerran, laitteen paikan kanssa, Trippyn palvelimelle, joka välittää molemmat Geoapifylle kävelyreittiä varten eikä tallenna tai kirjaa kumpaakaan. Kartan sulkeminen lopettaa sijainnin lukemisen. Trippyn Even Realities -lasien lisäosa voi näyttää etäisyyden ja suunnan matkasi kohteeseen, ja vain sen jälkeen, kun olet kytkenyt lisäosassa päälle asetuksen Location (sijainti). Puhelimesi antaa silloin sijaintinsa lisäosalle Even-sovelluksen kautta, ja lisäosa laskee etäisyyden puhelimessa. Sijainti lähtee puhelimesta vain silloin, kun olet kytkenyt lisäosassa päälle myös asetuksen Directions (reittiohjeet) ja pyydät laseilla painalluksella reittiä, suunnitellun kyydin lähtöpaikkaa tai joukkoliikenneyhteyttä. Jokainen tällainen pyyntö lähettää puhelimesi senhetkisen sijainnin (kun puhelin ei saa sijaintiaan: viimeisen tunnin aikana viimeksi luetun sijainnin, jota pidetään vain muistissa, tai sen puuttuessa suunnitelmasi edellisen kohteen paikan) ja kohteen sijainnin Trippyn palvelintoiminnolle. Kävely- tai ajoreittiä ja paikan hakua varten toiminto välittää ne Geoapifylle, OpenStreetMap-aineistoon perustuvalle reitityspalvelulle, ja palauttaa reitin laseille. Joukkoliikenneyhteyttä varten se välittää ne Googlelle (Routes API) ja, jos Google ei anna yhteyttä, Transitousille, yhteisön ylläpitämälle aikataulupalvelulle. Trippy ei tallenna eikä kirjaa lokiin kumpaakaan sijaintia eikä lähetä näille palveluille niiden mukana nimeäsi, tiliäsi, linkkiä tai puhelimesi osoitetta. Geoapify kertoo säilyttävänsä onnistuneen pyynnön tiedot yleensä enintään 24 tuntia. Transitous kertoo säilyttävänsä pyyntölokeja, joissa ovat pyydetyn matkan lähtö- ja päätepiste, enintään kaksi päivää. Google käsittelee saamansa tiedot omien ehtojensa mukaisesti. Kun reitti vie suunnitellun kulkutavan lähtöpaikalle (bussipysäkille, asemalle, laiturille), pyynnössä on kohteen sijainnin sijasta tämän lähtöpaikan nimi sellaisena kuin se on suunnitelmassasi sekä kulkuvälineen laji, ja Geoapify etsii paikan puhelimesi läheltä. Kun Route-sivu on auki laseilla, puhelin lukee sijaintinsa muutaman sekunnin välein, jotta pyyntöä varten on tuore sijainti ja jotta etenemistäsi reitillä voidaan seurata; nämä lukemat pysyvät puhelimessa. Käytön rajoittamiseksi Trippy säilyttää yhden päivän ajan tilikohtaisen reittipyyntöjen määrän: tilin ja ajan, ei koskaan sijaintia. Even-sovellus käsittelee sijaintia Even Realitiesin oman tietosuojakäytännön mukaisesti.',
            'Maksuja. Trippy on maksuton, sen kautta ei osteta tai varata mitään, eikä se saa palkkiota sivustoilta, joille se linkittää.',
          ],
        },
        { type: 'subheading', text: 'Arkaluonteiset tiedot vapaassa tekstissä' },
        { type: 'p', text: 'Ruokavaliokenttään ja huomiokenttiin voi kirjoittaa mitä tahansa. Ruokavalio voi paljastaa jotain terveydestäsi tai uskonnostasi. Kaikki, mitä kirjoitat niihin, tallennetaan matkan yhteyteen ja lähetetään tekoälymallille sellaisenaan Googlen palvelun maksuttomalla tasolla, jolla Google voi käyttää sitä tuotteidensa parantamiseen ja ihmiset voivat lukea sitä tarkistustyössä. Älä kirjoita arkaluonteisia henkilökohtaisia tietoja vapaan tekstin kenttiin. Kirjoita vain se, mitä suunnitelma tarvitsee, ja jätä pois nimet, henkilötunnukset ja passien numerot sekä kaikki sellainen terveydestäsi tai uskonnostasi, mitä suunnitelma ei tarvitse. Osio [Tekoälymallit ja Googlen maksuton taso](#/privacy/ai-models) kertoo lisää.' },
        { type: 'subheading', text: 'Tekniset tiedot, jotka muut palvelut näkevät' },
        { type: 'p', text: 'Kun selaimesi lataa Trippyn, se hakee myös fontteja, karttalaattoja, lippuja, logoja ja kuvia muilta palvelimilta. Jokainen näistä palvelimista näkee IP-osoitteesi ja selaimesi tyypin, kuten mikä tahansa verkkosivusto. Ne on lueteltu kohdassa [Kuka saa tietojasi](#/privacy/service-providers).' },
      ],
    },
    {
      id: 'ai-models',
      heading: 'Tekoälymallit ja Googlen maksuton taso',
      blocks: [
        { type: 'note', title: 'Älä kirjoita arkaluonteisia henkilökohtaisia tietoja vapaan tekstin kenttiin', text: [
          'Trippy lähettää matkapyyntösi ja suunnitelmasi Googlen Gemini-malleille Googlen palvelun maksuttomalla tasolla. Maksuttomalla tasolla Google voi käyttää lähetettyjä tietoja tuotteidensa parantamiseen, ja ihmiset voivat lukea niitä tarkistustyössä.',
          'Älä kirjoita arkaluonteisia henkilökohtaisia tietoja vapaan tekstin kenttiin: älä mitään terveydestäsi tai uskonnostasi äläkä henkilötunnusta tai passin numeroa.',
        ] },
        { type: 'p', text: 'Trippyn käyttö on maksutonta, koska se toimii Googlen Gemini-palvelun maksuttomalla tasolla. Googlen tätä tasoa koskevat ehdot poikkeavat sen maksullisista ehdoista: Google voi käyttää saamiaan kehotteita ja mallin antamia vastauksia tuotteidensa parantamiseen, ja aineistoa Googlen puolesta tarkistavat ihmiset voivat lukea sitä. Trippy ei voi kytkeä tätä pois. Jos Gemini ei toimi, suunnitelman kirjoittaa sen sijaan Mistral AI:n malli Mistralin omien ehtojen mukaan.' },
        { type: 'subheading', text: 'Mitä lähetetään' },
        {
          type: 'defs',
          rows: [
            { term: 'Kun suunnitelma kirjoitetaan', text: 'Matkapyyntö: kohteet, päivämäärät, vapaapäivät, matkustajien määrä, budjetti, lähtökaupunki ja kotimaa, majoitustoiveet, varatun hotellin osoite ja sisäänkirjautumispäivä, varattujen lentojen numerot, reitit ja ajat, kiinnostuksen kohteet sekä jokainen vapaan tekstin kenttä sellaisena kuin sen kirjoitit. Vapaan tekstin kenttiä ovat huomiot, pakolliset kohteet, vältettävät asiat, liitetyt taustatiedot ja ruokavaliot.' },
            { term: 'Kun muokkaat chatissa tai pyydät vaihtoehtoja', text: 'Viestisi ja matkan aktiviteetit, jotka ovat osa mallin kirjoittamaa tai sinun muokkaamaasi suunnitelmaa.' },
            { term: 'Kun kuvia tarkistetaan', text: 'Paikkojen nimet ja kuvaehdokkaat näistä paikoista.' },
            { term: 'Kun pyydät SIM- ja datavaihtoehtoja', text: 'Kohdemaa, matkan kuukausi ja pituus sekä matkustajien määrä ja verkkohaun löytämien julkisten verkkosivujen teksti. Jos olet antanut matkapuhelinoperaattorin, lähetetään myös operaattori, liittymä ja kotimaasi.' },
          ],
        },
        { type: 'subheading', text: 'Mitä ei lähetetä' },
        { type: 'p', text: 'Nimesi, sähköpostiosoitteesi, tilisi tunniste, passisi maa ja varausnumerosi eivät kuulu siihen, mitä Trippy lähettää tekoälymallille. Jos kirjoitat jonkin niistä vapaan tekstin kenttään, se lähtee tekstin mukana.' },
        { type: 'subheading', text: 'Mitä tämä tarkoittaa sinulle' },
        {
          type: 'list',
          items: [
            'Kirjoita vain se, mitä suunnitelma tarvitsee. Ruokavalion voi ilmaista sanalla tai parilla.',
            'Jätä pois sairaudet, uskonto, henkilökorttien ja passien numerot sekä muiden ihmisten nimet.',
            'Trippy ei voi perua eikä poistaa sitä, minkä tekoälypalvelun tarjoaja on jo saanut, ei edes sen jälkeen, kun poistat matkan tai tilisi.',
            'Jos et halua, että matkapyyntöä käsitellään näin, älä lähetä sitä. Voit silti lukea matkoja, jotka sinulla jo on.',
          ],
        },
      ],
    },
    {
      id: 'other-people',
      heading: 'Muiden ihmisten tiedot, jotka annat meille',
      blocks: [
        { type: 'p', text: 'Kaksi toimintoa koskee muitakin ihmisiä kuin sinua.' },
        {
          type: 'defs',
          rows: [
            { term: 'Matkaseura', text: ['Matkapyynnössä on matkustajien määrä ja seurueen passien maat luettelona. Trippy ei kysy matkaseurasi nimiä eikä mitään muutakaan heistä.', 'Ennen kuin annat matkakumppanisi kansalaisuuden, varmista, että hänelle sopii, että annat sen maahantulovaatimusten tarkistamista varten.'] },
            { term: 'Yhteiskäyttäjät', text: ['Kun kutsut jonkun matkalle, kirjoitat hänen sähköpostiosoitteensa. Trippy tallentaa sen matkan yhteyteen ja näyttää sen sinulle ja kutsutulle. Trippy ei lähetä hänelle sähköpostia. Hän pääsee matkaan, kun hän kirjautuu Trippyyn Google-tilillä, jolla on tuo osoite.', 'Kutsu vain ihmisiä, jotka ovat suostuneet kutsuun, ja kerro heille, että Trippy säilyttää heidän sähköpostiosoitettaan tätä tarkoitusta varten. Voit poistaa yhteiskäyttäjän matkan sivulla, jolloin kyseiselle matkalle tallennettu osoite poistetaan.'] },
          ],
        },
        { type: 'p', text: 'Jos olet itse tällainen henkilö ja haluat tietosi pois, kirjoita tietosuojavastaavallemme: {dpoEmail}.' },
      ],
    },
    {
      id: 'consent',
      heading: 'Suostumus',
      blocks: [
        { type: 'p', text: 'Keräämme, käytämme ja luovutamme henkilötietojasi vain suostumuksellasi tai silloin, kun PDPA tai muu laki sallii sen tai vaatii sitä ilman suostumusta.' },
        { type: 'subheading', text: 'Miten annat suostumuksen' },
        {
          type: 'list',
          items: [
            '**Kun luot tilin:** Painamalla painiketta Sign in with Google annat suostumuksesi siihen, että keräämme tilisi tunnistetiedot sekä käyttömäärät ja vianmäärityslokit, joita sovellus kirjaa käyttösi aikana, edellä lueteltuihin tarkoituksiin.',
            '**Kun käytät jotain toimintoa:** Tässä käytännössä kerrotaan, mihin kutakin vastausta käytetään. Kun täytät profiilisi, lähetät matkapyynnön, kutsut yhteiskäyttäjän, luot jakolinkin tai otat kalenterilinkin käyttöön, annat suostumuksesi siihen, että tietoja käytetään kyseistä toimintoa varten ja että ne lähetetään palveluntarjoajille, joita toiminto tarvitsee. Matkapyynnössä, chat-muokkauksessa, vaihtoehtojen pyytämisessä sekä SIM- ja datavaihtoehtojen pyytämisessä näihin kuuluvat Googlen Gemini-mallit maksuttomalla tasolla niillä ehdoilla, jotka kerrotaan osiossa [Tekoälymallit ja Googlen maksuton taso](#/privacy/ai-models). Kun yhdistät iCloud-kalenterin, rastitat ruudun, jolla hyväksyt, että Trippy tallentaa sovelluskohtaisen salasanasi.',
            '**Kun selaimesi kysyy:** Ilmoitukset ovat pois päältä, kunnes sallit ne selaimen kysyessä.',
            '**Kun kytket lasien lisäosassa päälle asetuksen Location (sijainti):** Location on pois päältä, kunnes kytket sen päälle Trippy-lisäosan sivulla Even-sovelluksessa. Jos Even-sovelluksella ei vielä ole puhelimesi sijaintilupaa, se pyytää sitä. Valinta säilyy puhelimesi Even-sovelluksessa.',
            '**Kun kytket lasien lisäosassa päälle asetuksen Directions (reittiohjeet):** Directions on pois päältä, kunnes kytket sen päälle samalla sivulla, ja se tarvitsee asetuksen Location. Päälle kytkeminen ei lähetä mitään. Sijainti lähetetään vain, kun napautat lasien Route-sivulla tai Transit-sivulla Ask tai Start-sivulla reittiä tai Find, jolloin sivun alareunassa lukee Sends position, kerran jokaista napautusta kohden, eikä koskaan taustalla.',
          ],
        },
        { type: 'subheading', text: 'Oletettu suostumus' },
        { type: 'p', text: 'PDPA:n mukaan sinun katsotaan joissakin tilanteissa antaneen suostumuksesi ilman erillistä pyyntöä (deemed consent). Trippyä näistä koskee kaksi.' },
        {
          type: 'list',
          items: [
            '**Toimintasi perusteella:** Kun annat tietoja oma-aloitteisesti tarkoitukseen, joka käy asiayhteydestä selvästi ilmi, esimerkiksi kirjoitat ruokavaliosi, jotta suunnitelma sopii sinulle, sinun katsotaan suostuvan tietojen käyttöön tuohon tarkoitukseen.',
            '**Sopimuksen täyttämiseksi:** Kun pyydät Trippyä tekemään jotain, mihin se pystyy vain välittämällä tietosi palveluntarjoajalle, esimerkiksi tallentamaan matkan Supabaseen tai lähettämään matkapyynnön tekoälymallin kirjoitettavaksi, sinun katsotaan suostuvan tähän luovutukseen ja siihen, että palveluntarjoaja käyttää tietoja tehtävän hoitamiseen.',
          ],
        },
        { type: 'p', text: 'Emme nojaa ilmoitukseen perustuvaan oletettuun suostumukseen. Jos joskus haluamme käyttää tietojasi uuteen tarkoitukseen, kysymme sinulta ensin.' },
        { type: 'subheading', text: 'Mikä on pakollista ja mikä vapaaehtoista' },
        {
          type: 'defs',
          rows: [
            { term: 'Pakollista', text: 'Google-tili, josta saamme sähköpostiosoitteesi, nimesi ja kuvasi. Suunnitelmaa varten matkapyynnössä on oltava vähintään se, minne olet menossa, milloin tai kuinka pitkäksi aikaa ja kuinka monta matkustajaa on.' },
            { term: 'Vapaaehtoista', text: 'Passin maa ja matkaseuran passit, matkapuhelinoperaattori ja liittymä, ruokavaliot, huomiot, pakolliset kohteet, vältettävät asiat, liitetyt taustatiedot, varattu hotelli, varatut lennot, lento- ja majoitustoiveet, yhteiskäyttäjät, jakolinkit, kalenterilinkki, iCloud-kalenterin yhteys, ilmoitukset, lasien lisäosan Location-asetus ja lasien lisäosan Directions-asetus. Jos jätät nämä pois, suunnitelma on vähemmän räätälöity tai jokin toiminto jää käyttämättä. Trippyn käyttöä se ei estä.' },
          ],
        },
        { type: 'p', text: 'Emme pyydä enempää kuin toiminto tarvitsee, emmekä aseta suostumusta mihinkään muuhun Trippyn käytön ehdoksi.' },
        { type: 'subheading', text: 'Markkinointiviestit' },
        { type: 'p', text: 'Trippy ei lähetä markkinointia sähköpostilla tai tekstiviestillä eikä soita markkinointipuheluita. Sovellus ei lähetä minkäänlaista sähköpostia. Kirjoitamme sinulle vain vastataksemme pyyntöösi tai kertoaksemme asiasta, josta meidän on ilmoitettava, kuten tietoturvaloukkauksesta tai tilisi sulkemisesta.' },
      ],
    },
    {
      id: 'withdrawal',
      heading: 'Suostumuksen peruuttaminen',
      blocks: [
        { type: 'p', text: 'Voit peruuttaa suostumuksesi henkilötietojesi keräämiseen, käyttöön tai luovuttamiseen milloin tahansa, yhden tarkoituksen osalta tai kaikkien. Peruuttaminen on maksutonta. Peruutat suostumuksen sovelluksessa poistamalla kyseiset tiedot tai poistamalla tilisi. Kenenkään ei tarvitse tehdä sitä puolestasi.' },
        { type: 'subheading', text: 'Miten peruutat' },
        {
          type: 'defs',
          rows: [
            { term: 'Sovelluksessa', text: ['Poista yhteiskäyttäjä tai paina Stop sharing matkan sivulla.', 'Poista kalenterilinkki käytöstä tai katkaise iCloud-kalenterin yhteys asetuksissa (Settings) kohdassa Calendar.', 'Kytke Directions (reittiohjeet) tai Location (sijainti) pois päältä Trippy-lisäosan sivulla Even-sovelluksessa tai peru Even-sovelluksen sijaintilupa puhelimesi asetuksista.', 'Poista matka etusivulta tai matkan sivulta. Poista kaikki matkasi asetuksissa (Settings) kohdassa Data.', 'Aseta passin maaksi Not set, tyhjennä matkapuhelinoperaattori ja liittymä tai vaihda nimesi ja kotikaupunkisi asetuksissa kohdassa You.', 'Tyhjennä laitteellasi säilytettävät kopiot asetuksissa kohdassa Data tai kirjaudu ulos.', 'Kytke tämän sivuston ilmoitukset pois selaimesi asetuksista.', 'Poista tilisi asetuksissa kohdassa Account painikkeella Delete my account. Se peruuttaa suostumuksesi kaikkeen kerralla.'] },
            { term: 'Kirjoittamalla meille', text: 'Kaikessa, mihin sovellus ei pysty, kirjoita tietosuojavastaavallemme: {dpoEmail}. Kerro, minkä tietojesi käytön haluat lopettaa.' },
          ],
        },
        { type: 'subheading', text: 'Kauanko se kestää' },
        { type: 'p', text: 'Sovelluksen omat toiminnot vaikuttavat heti. Kirjallisesta pyynnöstä tarvitsemme ilmoituksen kohtuullisen ajan etukäteen, jotta ehdimme toimia sen mukaan. Toteutamme pyynnön yleensä 10 arkipäivän kuluessa sen saapumisesta, ja jos tarvitsemme enemmän aikaa, kerromme miksi ja mihin mennessä.' },
        { type: 'subheading', text: 'Mitä peruuttamisesta seuraa' },
        { type: 'p', text: 'Kun saamme kirjallisen pyyntösi, kerromme, mitä peruuttaminen käytännössä tarkoittaa, jotta voit päättää asiasta tosiasioiden pohjalta. Lyhyesti jokaisesta asiasta, johon annetun suostumuksen voit peruuttaa:' },
        facts([], [
            ['Tilisi tunnistetietojen säilyttäminen', 'Peruutat tämän poistamalla tilisi. Tili, profiilisi ja omistamasi matkat poistetaan, etkä voi enää kirjautua niihin.'],
            ['Matkapyyntöjen lähettäminen tekoälymalleille', 'Trippy ei voi kirjoittaa sinulle uusia suunnitelmia, ehdottaa vaihtoehtoja eikä muokata matkaa chatissa. Voit yhä lukea nykyisiä matkojasi ja tuoda muualla kirjoitettuja suunnitelmia.'],
            ['Passisi maan säilyttäminen', 'Maahantulovaatimusten kortti ei voi enää kertoa, mitä passisi vaatii.'],
            ['Kotikaupunkisi ja valuuttasi säilyttäminen', 'Suunnitelmat eivät enää ala kotikaupungistasi, eikä hintoja näytetä omassa valuutassasi.'],
            ['Matkapuhelinoperaattorisi ja liittymäsi säilyttäminen', 'SIM- ja datavaihtoehdot eivät voi enää kertoa, mitä verkkovierailu omalla liittymälläsi maksaa. Jo tarkistettu matka säilyttää operaattorin ja liittymän, joilla se tarkistettiin, kunnes tarkistat sen uudelleen tai poistat matkan.'],
            ['Matkan jakaminen', 'Linkki lakkaa toimimasta kaikilta, joilla se on, tai yhteiskäyttäjä menettää pääsynsä.'],
            ['Kalenterilinkki', 'Linkki lakkaa toimimasta, ja sitä käyttävä kalenteri tyhjenee, kun se seuraavan kerran päivittyy.'],
            ['iCloud-kalenterin yhteys', 'Trippy poistaa Apple ID -tunnuksesi ja sovelluskohtaisen salasanan eikä enää kirjoita iCloud-kalenteriisi. Sinä päätät, poistetaanko myös Trippy-kalenteri iCloudista. Jos se jää, sen tapahtumat pysyvät ennallaan. Sovelluskohtainen salasana on yhä olemassa Applella, kunnes poistat sen osoitteessa account.apple.com.'],
            ['Tiliäsi koskevat vianmäärityslokit', 'Tilin poistaminen poistaa tilisi lokimerkinnät. Sovellus kirjoittaa lokia aina, kun olet kirjautuneena, joten uusien merkintöjen lopettaminen tarkoittaa tilin poistamista.'],
        ]),
        { type: 'p', text: 'Kun olet peruuttanut suostumuksesi, lopetamme käytön, jota vastustit, ja pyydämme myös palveluntarjoajia, jotka käsittelevät tietoja puolestamme, lopettamaan sen. Emme voi vetää takaisin matkapyyntöä, jonka tekoälymalli on jo vastaanottanut.' },
        { type: 'subheading', text: 'Mihin peruuttaminen ei vaikuta' },
        { type: 'p', text: 'Suostumuksen peruuttaminen ei kumoa sitä, mitä tiedoillasi tehtiin ennen peruutusta. Se ei myöskään estä meitä säilyttämästä tai käyttämästä henkilötietoja silloin, kun PDPA tai muu kirjoitettu laki vaatii sitä tai sallii sen ilman suostumusta, esimerkiksi ehtojemme rikkomisen tutkimiseksi, viranomaisen lainmukaiseen pyyntöön vastaamiseksi tai oikeusvaateen käsittelemiseksi.' },
      ],
    },
    {
      id: 'access-and-correction',
      heading: 'Tietojesi näkeminen ja korjaaminen',
      blocks: [
        { type: 'subheading', text: 'Sovelluksessa' },
        { type: 'p', text: 'Suurin osa siitä, mitä Trippy sinusta säilyttää, näkyy ruudulla. Profiilisi on asetuksissa (Settings) kohdissa You ja Money and units, ja voit muuttaa sitä siellä. Tili, jolla olet kirjautuneena, näkyy kohdassa Account. Jokainen matka suunnitelmineen, yhteiskäyttäjineen ja jakolinkkeineen on omalla sivullaan, jolla voit muokata sitä. Kalenterilinkkisi ja iCloud-kalenterin yhteytesi ovat asetuksissa kohdassa Calendar. Sovelluskohtaista salasanaa ei näytetä enää uudelleen. Laitteellesi tallennetut matkat on lueteltu asetuksissa kohdassa Data. Sovellus ei näytä matkapyyntöä siinä muodossa kuin se tallennettiin, käyttömääriä eikä vianmäärityslokeja. Pyydä ne meiltä.' },
        { type: 'p', text: 'Nimesi ja kuvasi tulevat Google-tililtäsi. Jos haluat vaihtaa kuvan, vaihda se Googlessa. Nimen, jonka Trippy näyttää, voit vaihtaa asetuksissa.' },
        { type: 'subheading', text: 'Pyynnöstä' },
        { type: 'p', text: 'Sinulla on oikeus pyytää meiltä henkilötiedot, joita säilytämme sinusta, ja tieto siitä, miten olemme käyttäneet tai luovuttaneet niitä pyyntöäsi edeltäneen vuoden aikana. Sinulla on myös oikeus pyytää meitä korjaamaan virhe tai puute. Kirjoita tietosuojavastaavallemme: {dpoEmail}.' },
        {
          type: 'defs',
          rows: [
            { term: 'Kuinka nopeasti vastaamme', text: 'Niin pian kuin se on kohtuudella mahdollista. Jos emme pysty antamaan tietoja tai tekemään korjausta 30 päivän kuluessa pyynnöstäsi, kerromme näiden 30 päivän aikana, milloin pystymme.' },
            { term: 'Mitä se maksaa', text: 'Ei mitään. Emme peri maksua tietojen antamisesta emmekä korjaamisesta.' },
            { term: 'Henkilöllisyytesi varmistaminen', text: 'Voimme pyytää sinua kirjoittamaan tilisi sähköpostiosoitteesta tai vahvistamaan pyynnön sen kautta, ennen kuin luovutamme mitään.' },
            { term: 'Kun korjaamme', text: 'Teemme korjauksen niin pian kuin se on käytännössä mahdollista ja lähetämme korjatut tiedot jokaiselle organisaatiolle, jolle luovutimme ne edeltäneen vuoden aikana, paitsi jos kyseinen organisaatio ei enää tarvitse niitä.' },
            { term: 'Milloin voimme kieltäytyä', text: 'PDPA sallii tai vaatii kieltäytymisen joissakin tapauksissa, esimerkiksi jos tietojen antaminen paljastaisi toisen henkilön henkilötietoja tai jos pyyntö on perusteeton tai tehty kiusantekotarkoituksessa. Jos kieltäydymme, kerromme sen sinulle ja säilytämme kopion kyseisistä tiedoista vähintään 30 päivää, jotta voit pyytää päätöksen uudelleenarviointia. Jos emme tee korjausta, merkitsemme tietojen yhteyteen, mitä korjausta pyysit.' },
          ],
        },
        { type: 'p', text: 'PDPA:ssa säädetään myös oikeudesta saada tietonsa siirretyksi toiselle organisaatiolle. Tämän käytännön päivämääränä se osa laista ei ollut vielä tullut voimaan. Sillä välin voit viedä minkä tahansa matkan PDF-tiedostoksi matkan sivulta.' },
      ],
    },
    {
      id: 'accuracy',
      heading: 'Tietojesi pitäminen oikeina',
      blocks: [
        { type: 'p', text: 'Huolehdimme kohtuullisin toimin siitä, että henkilötiedot ovat oikeita ja täydellisiä, kun käytämme niitä sinuun vaikuttavan päätöksen tekemiseen tai välitämme niitä jollekulle muulle. Käytännössä lähes kaikki tiedot tulevat suoraan sinulta tai Google-tililtäsi, ja Trippy käyttää niitä sellaisinaan.' },
        { type: 'p', text: 'Siksi sinun osuutesi on tärkeä. Maahantulovaatimusten kortti pitää paikkansa vain niiden passien osalta, jotka annoit, ja suunnitelma vain niiden päivämäärien ja paikkojen osalta, jotka annoit. Pidä profiilisi ajan tasalla ja korjaa matkapyyntö, jos suunnitelmasi muuttuvat.' },
      ],
    },
    {
      id: 'protection',
      heading: 'Miten suojaamme tietojasi',
      blocks: [
        { type: 'p', text: 'Käytämme kohtuullisia turvajärjestelyjä estääksemme tietojen luvattoman saannin, keräämisen, käytön, luovuttamisen, kopioinnin, muuttamisen, hävittämisen ja katoamisen. Käytössä ovat nämä.' },
        {
          type: 'list',
          items: [
            '**Salatut yhteydet:** Sivusto ja kaikki pyynnöt tietokantaamme, kirjautumispalveluumme ja palvelinfunktioihimme kulkevat HTTPS-yhteydellä.',
            '**Trippyllä ei ole kirjautumissalasanaa:** Kirjautua voi vain Googlen kautta. Google tarkistaa salasanasi ja kertoo meille, kuka olet. Ainoa salasana, joka Trippyllä on, on Applen sovelluskohtainen salasana niiltä, jotka yhdistävät iCloud-kalenterin. Se tallennetaan salattuna, avain säilytetään erillään tietokannasta, eikä salasanaa koskaan lähetetä takaisin selaimeen.',
            '**Pääsysäännöt tietokannassa:** Jokaisessa taulussa on rivitason säännöt: tili voi lukea ja muuttaa vain omaa profiiliaan ja omia matkojaan sekä matkoja, joihin se on kutsuttu, saamansa roolin rajoissa.',
            '**Tarkistukset palvelimella:** Funktiot, jotka kirjoittavat suunnitelmia, vastaavat chat-muokkauksiin ja hakevat kuvia, hyväksyvät pyyntöjä vain kirjautuneelta tililtä, ja suunnitelman kirjoittajalla ja chat-muokkaajalla on päivärajat.',
            '**Karsitut jakolinkit:** Jakolinkki näyttää matkasta suppeamman kopion. Katso [Jakolinkit ja yhteiskäyttäjät](#/privacy/shared-links).',
            '**Avaimet pysyvät poissa laitteeltasi:** Tekoäly- ja kuvapalvelujen avaimet säilytetään palvelimella. Selaimesi ei koskaan saa niitä.',
            '**Rajattu ylläpito:** Niiden ihmisten lisäksi, joille jaat matkan, profiiliasi, matkojasi ja vianmäärityslokeja voi lukea vain tili, jolle ylläpitäjä on antanut pääkäyttäjän roolin. Ylläpitäjä pääsee tietokantaan myös palveluntarjoajan oman hallintakonsolin kautta. Käytämme tätä pääsyä vain vikojen korjaamiseen, pyyntöihisi vastaamiseen ja ehtojemme valvomiseen.',
          ],
        },
        { type: 'subheading', text: 'Rajoitukset, jotka sinun on hyvä tietää' },
        {
          type: 'list',
          items: [
            'Kirjautumisistuntosi ja verkotonta käyttöä varten säilytettävät matkojen kopiot tallennetaan selaimeesi salaamattomina, kuten verkkosovelluksissa on tavallista. Kirjaudu yhteisellä tai lainatulla laitteella ulos, kun lopetat. Uloskirjautuminen poistaa laitteelta istunnon, profiilin tiivistelmän ja verkottomat matkat.',
            'Matkojen kuvat, jotka palvelimemme kopioivat lisensoiduista lähteistä, säilytetään julkisessa tiedostovarastossa. Ne ovat kuvia paikoista, eivät sinusta, eikä varastoa voi selata, mutta kuka tahansa, jolla on kuvan osoite, voi avata sen.',
            'Jakolinkki toimii kenellä tahansa, jolla se on, joten lähetä se vain ihmisille, joille uskot suunnitelman. Sama koskee kalenterilinkkiäsi, joka toimii, kunnes nollaat sen tai poistat sen käytöstä.',
            'Mikään tallennus- tai siirtotapa ei ole täysin turvallinen. Emme voi luvata, ettei tietoturvaloukkausta koskaan tapahdu. Osio [tietoturvaloukkauksista](#/privacy/breach) kertoo, mitä teemme, jos niin käy.',
          ],
        },
      ],
    },
    {
      id: 'retention',
      heading: 'Kuinka kauan säilytämme tietojasi',
      blocks: [
        { type: 'p', text: 'Säilytämme henkilötietoja vain niin kauan kuin tarkoitus, jota varten ne kerättiin, niitä yhä tarvitsee tai oikeudellinen tai toiminnallinen syy sitä vaatii. Sen jälkeen poistamme ne tai poistamme sen, mikä yhdistää ne sinuun. Jokaista alla olevaa tietoryhmää säilytetään, kunnes sen kohdalla mainittu asia tapahtuu.' },
        facts([], [
            ['Tilin tunnistetiedot ja profiili', 'Poistat tilisi.'],
            ['Matkat pyyntöineen, suunnitelmineen, yhteiskäyttäjineen ja jakolinkkeineen', 'Poistat matkan tai tilisi. Matkan poistaminen poistaa myös sen suunnitelman kirjoitusajot, yhteiskäyttäjät ja jakolinkin.'],
            ['Jakolinkit', 'Jakolinkki lakkaa toimimasta 7 päivän kuluttua sen luomisesta, ja sen jälkeen se poistetaan. Se päättyy aiemmin, jos painat Stop sharing tai poistat matkan. Voit luoda uuden linkin milloin tahansa.'],
            ['Kalenterilinkki', 'Nollaat sen, poistat sen käytöstä tai poistat tilisi. Nollaus luo uuden linkin, ja vanha lakkaa toimimasta.'],
            ['iCloud-kalenterin yhteys, Apple ID -tunnuksesi ja sovelluskohtainen salasana', 'Katkaiset yhteyden tai poistat tilisi. Yhdistämisyritystesi ajankohdat säilytetään hieman pidempään, jotta yritysten määrää voidaan rajoittaa, ja ne poistetaan, kun poistat tilisi.'],
            ['Yhteiskäyttäjien sähköpostiosoitteet', 'Poistat yhteiskäyttäjän, tai matka poistetaan.'],
            ['Chat-muokkausten viestit', 'Trippy ei tallenna niitä. Ne katoavat sovelluksesta, kun suljet sivun.'],
            ['Päivittäiset käyttömäärät', 'Noin 7 päivää niin kauan kuin käytät toimintoa: sitä vanhemmat määrät poistetaan, kun tililtäsi käytetään toimintoa seuraavan kerran. Määrät, jotka jäävät jäljelle lopetettuasi, poistetaan, kun poistat tilisi.'],
            ['Lasien lisäosan reittipyyntöjen määrä', 'Yksi päivä. Siinä on tili ja aika, ei koskaan sijaintia.'],
            ['Vianmäärityslokit', 'Enintään yhden vuoden. Vuotta vanhemmat merkinnät poistetaan automaattisesti. Tilisi merkinnät poistetaan aiemmin, jos poistat tilisi. Kun poistat yksittäisen matkan, sen merkinnät säilyvät siihen asti, mutta matkan kenttä tyhjennetään.'],
            ['Palvelimiemme kopioimat matkojen kuvat', 'Ne voivat säilyä yksittäisen matkan poistamisen jälkeen matkan tunnisteen alle tallennettuina. Tilin poistaminen poistaa jokaisen omistamasi matkan tallennetut kuvat. Ne ovat julkaistuja kuvia kohteista ja paikoista eivätkä kerro sinusta mitään.'],
            ['Istunto, profiilin tiivistelmä ja verkottomat matkat selaimessasi', 'Kirjaudut ulos, tyhjennät ne asetuksissa (Settings) kohdassa Data tai poistat tilisi kyseisellä laitteella.'],
            ['Asetukset, rastit ja paikkakuntaryhmät selaimessasi', 'Tyhjennät sivuston tiedot selaimestasi tai poistat tilisi kyseisellä laitteella. Kaikkien matkojesi poistaminen asetuksissa poistaa myös niiden rastit.'],
            ['Keskeneräinen matkapyyntö', 'Suljet selaimen välilehden.'],
        ]),
        { type: 'subheading', text: 'Matkojen poistaminen' },
        { type: 'p', text: 'Yhden matkan voit poistaa etusivulta tai matkan sivulta. Kaikki omistamasi matkat voit poistaa asetuksissa kohdassa Data. Poisto tapahtuu heti, eikä sitä voi kumota. Matkat, jotka muut ovat jakaneet sinulle, ovat heidän ja säilyvät.' },
        { type: 'subheading', text: 'Tilin poistaminen' },
        { type: 'p', text: 'Poistat tilisi itse sovelluksessa. Avaa asetukset (Settings), siirry kohtaan Account ja paina Delete my account. Sinun ei tarvitse kirjoittaa kenellekään, eikä kenenkään tarvitse hyväksyä poistoa. Poisto alkaa heti, eikä sitä voi perua.' },
        {
          type: 'defs',
          rows: [
            { term: 'Mitä se poistaa', text: ['Kirjautumisesi Trippyyn ja profiilisi.', 'Jokaisen omistamasi matkan päivineen, kohteineen, jakolinkkeineen ja yhteiskäyttäjineen.', 'Kalenterilinkkisi sekä iCloud-kalenterin yhteytesi tallennettuine Apple ID -tunnuksineen ja sovelluskohtaisine salasanoineen.', 'Käyttömääräsi ja tilisi vianmäärityslokien merkinnät.', 'Näiden matkojen tallennetut kuvat.', 'Kaiken, mitä Trippy säilyttää sillä laitteella, jolla poiston teet: kirjautumisistunnon, profiilin tiivistelmän, verkottomat matkat, asetukset ja rastit.'] },
            { term: 'Mitä se ei voi poistaa', text: ['Kopioita palvelinten tarjoajan varmuuskopioista. Ne häviävät, kun varmuuskopiot vanhenevat.', 'Sitä, minkä tekoäly- ja kuvapalvelujen tarjoajat olivat jo saaneet, kun suunnitelmasi kirjoitettiin. Ne säilyttävät tai poistavat sen omien ehtojensa mukaan.', 'Kopioita, jotka sinä tai muut olette tallentaneet, esimerkiksi PDF-tiedostoja.', 'iCloud-tililläsi olevaa Trippy-kalenteria ja Applella olevaa sovelluskohtaista salasanaa, jos yhdistit iCloud-kalenterin. Katkaise ensin yhteys ja valitse kalenterin poistaminen tai poista kalenteri kalenterisovelluksessasi, ja poista salasana osoitteessa account.apple.com.', 'Muiden omistamia matkoja, jotka on jaettu sinulle. Ne pysyvät omistajillaan.'] },
          ],
        },
        { type: 'p', text: 'Jos olet käyttänyt Trippyä muilla laitteilla, kirjaudu niillä ulos tai tyhjennä sivuston tiedot selaimesta, niin myös niillä säilytetyt tiedot poistuvat.' },
        { type: 'p', text: 'Jos kirjaudut sen jälkeen uudelleen samalla Google-tilillä, syntyy uusi, tyhjä tili. Jos et halua, että Google tarjoaa Trippyä yhdistettynä sovelluksena, poista se Google-tilisi asetuksista.' },
        { type: 'subheading', text: 'Varmuuskopiot ja oikeudelliset säilytysvelvoitteet' },
        { type: 'p', text: 'Poistetut tiedot voivat säilyä tietokantapalvelumme tarjoajan varmuuskopioissa, kunnes ne vanhenevat. Voimme säilyttää tiettyjä tietoja pidempään, jos laki sitä vaatii tai jos tarvitsemme niitä riitaa tai tutkintaa varten, ja vain niin kauan kuin se kestää.' },
      ],
    },
    {
      id: 'service-providers',
      heading: 'Kuka saa tietojasi',
      blocks: [
        { type: 'p', text: 'Emme myy henkilötietoja, vuokraa niitä emmekä anna niitä mainostajille. Trippy tarvitsee kuitenkin toimiakseen muita palveluja, ja jokainen saa vain sen, mitä sen tehtävä vaatii. Ensimmäisessä luettelossa ovat palvelut, joille palvelimemme lähettävät tietoja. Toisessa ovat palvelimet, joihin oma selaimesi ottaa yhteyttä, kun käytät Trippyä.' },
        facts(['Saa:'], [
            ['Supabase', 'Ylläpitää kirjautumista, tietokantaa, tiedostovarastoa ja palvelinfunktioita. Tietokanta, kirjautuminen ja tallennetut kuvat ovat Singaporessa, Amazon Web Servicesin Singaporen alueella.', 'Kaiken, mitä tililläsi on: Googlelta saadut tunnistetiedot, profiilin, matkat, yhteiskäyttäjien sähköpostiosoitteet, jakolinkit, kalenterilinkin, iCloud-kalenterin yhteyden salattuine salasanoineen, käyttömäärät ja lokit sekä reittipyyntöjen määrän, jota säilytetään yksi päivä'],
            ['Google, kirjautumista varten', 'Vahvistaa, kuka olet, kun painat Sign in with Google', 'Kirjaudut Googlen omalla sivulla. Google saa tietää, että käytät Trippyä, ja lähettää sähköpostiosoitteesi, nimesi ja kuvasi kirjautumispalveluumme.'],
            ['Google Gemini', 'Ensisijainen tekoälymalli, jota käytetään Googlen palvelun maksuttomalla tasolla. Se kirjoittaa suunnitelmat, vastaa chat-muokkauksiin, ehdottaa vaihtoehtoja, tarkistaa kuvaehdokkaat ja lukee verkkosivuja SIM- ja datavaihtoehtoja varten.', 'Matkapyynnön: kohteet, päivämäärät, vapaapäivät, matkustajien määrän, budjetin, lähtökaupungin ja kotimaan, majoitustoiveet, varatun hotellin osoitteen ja sisäänkirjautumispäivän, varattujen lentojen numerot, reitit ja ajat, kiinnostuksen kohteet sekä vapaan tekstisi ruokavalioineen. Chat-muokkauksissa viestisi ja matkan aktiviteetit. Kuvissa paikkojen nimet ja kuvaehdokkaat. Kun tuot asiakirjan, sen teksti lähetetään Google Geminille suunnitelmaksi muutettavaksi, eikä itse tiedostoa tallenneta. SIM- ja datavaihtoehdoissa kohdemaan, matkan kuukauden ja pituuden, matkustajien määrän ja julkisten verkkosivujen tekstin sekä, jos olet antanut matkapuhelinoperaattorin, operaattorin, liittymän ja kotimaasi.'],
            ['Mistral AI', 'Varalla oleva tekoälymalli, jota käytetään suunnitelmaan vain, jos Gemini ei toimi', 'Saman matkapyynnön kuin Gemini'],
            ['Serper ja Tavily', 'Kuvahaku Google Mapsin paikkojen ja verkon kuvahaun kautta, kun lisensoiduista lähteistä ei löydy mitään. Verkkohaku, kun pyydät SIM- ja datavaihtoehtoja', 'Suunnitelman paikkojen nimet, kaupungin ja karttakoordinaatit. Pyynnössä nimeämäsi hotelli voi olla yksi paikoista. SIM- ja datavaihtoehdoissa kohdemaan ja matkan vuoden sekä, jos olet antanut matkapuhelinoperaattorin, operaattorin ja liittymän.'],
            ['Wikimedia (Wikipedia, Wikimedia Commons, Wikidata), Openverse, Pexels ja Mapillary', 'Lisensoidut kuvat kohteista ja paikoista', 'Kohteiden ja paikkojen nimet ja karttakoordinaatit'],
            ['Overpass, OpenStreetMapin tietojen hakupalvelu', 'Kohteen lähellä olevien paikkojen etsiminen', 'Paikannimet ja karttakoordinaatit'],
            ['Photon by Komoot', 'Paikkahaku ja sen paikkakunnan nimeäminen, jossa kohde sijaitsee', 'Hakemasi paikannimet ja kohteiden karttakoordinaatit'],
            ['OSRM:n julkinen reitityspalvelu', 'Kävelyohjeet, kun muokkaat aktiviteettia', 'Kaksi karttakoordinaattiparia'],
            ['Geoapify', 'Lasien lisäosan kävely- ja ajoreitit, jotka lasketaan OpenStreetMap-aineistosta, vain kun pyydät reittiä Directions-asetuksen ollessa päällä', 'Kaksi karttakoordinaattiparia: missä puhelimesi on ja missä kohde on. Ei nimeä, tiliä, linkkiä eikä puhelimen osoitetta. Suunnitellun matkan lähtöpaikan (aseman, pysäkin, noutopaikan) etsimiseksi: sen nimi ja kulkuvälineen laji sekä suunnitelmasi edellisen kohteen koordinaatit, tai puhelimesi koordinaatit, jos suunnitelmassa ei ole sellaista paikkaa.'],
            ['Google Routes', 'Lasien lisäosan joukkoliikenneyhteydet, vain kun pyydät yhteyttä Directions-asetuksen ollessa päällä', 'Kaksi karttakoordinaattiparia: missä puhelimesi on ja missä kohde on. Ei nimeä, tiliä, linkkiä eikä puhelimen osoitetta. Google käsittelee ne omien ehtojensa mukaisesti.'],
            ['Transitous', 'Lasien lisäosan joukkoliikenneyhteydet, jotka lasketaan julkisista aikatauluista, vain kun pyydät yhteyttä Directions-asetuksen ollessa päällä eikä Google anna yhteyttä', 'Samat kaksi karttakoordinaattiparia sekä sovelluksen nimi ja yhteysosoitteemme. Ei nimeäsi, tiliäsi, linkkiä eikä puhelimesi osoitetta. Transitous kertoo säilyttävänsä pyyntölokeja, joissa ovat pyydetyn matkan lähtö- ja päätepiste, enintään kaksi päivää.'],
            ['Apple, iCloud-kalenteria varten', 'Säilyttää Trippy-nimistä kalenteria omalla iCloud-tililläsi, vain jos yhdistät iCloud-kalenterin', 'Kalenteriin kirjoitetut matkatapahtumat: päivät, kohteet, majoitukset, lennot ja muut siirtymät paikkoineen, aikoineen, huomioineen ja varausnumeroineen. Apple ID -tunnuksesi ja sovelluskohtaisen salasanasi, jotka lähetetään Applelle kirjautumistietoina aina, kun Trippy kirjoittaa kalenteriin.'],
            ['GitHub Pages', 'Ylläpitää Trippyn verkkosivuston tiedostoja', 'Sivupyyntösi. Sinne ei tallenneta tilitietoja.'],
        ]),
        { type: 'subheading', text: 'Mitä tekoälymallit eivät saa' },
        { type: 'p', text: 'Nimesi, sähköpostiosoitteesi, tilisi tunniste, passisi maa ja varausnumerot eivät kuulu siihen, mitä Trippy lähettää Geminille tai Mistralille. Vapaa teksti on poikkeus: se lähetetään täsmälleen niin kuin sen kirjoitit, joten kaikki henkilökohtainen, mitä siihen kirjoitat, lähtee mukana.' },
        { type: 'p', text: 'Trippy käyttää Geminiä Googlen palvelun maksuttomalla tasolla. Googlen tätä tasoa koskevien ehtojen mukaan Google voi käyttää lähetettyjä tietoja ja mallin vastauksia tuotteidensa parantamiseen, ja ihmiset voivat lukea niitä tarkistustyössä. Mistral käsittelee saamansa tiedot omien ehtojensa mukaan. Osio [Tekoälymallit ja Googlen maksuton taso](#/privacy/ai-models) kertoo, mitä lähetetään ja mitä kannattaa jättää pois.' },
        facts(['Näkee:'], [
            ['Google Fonts', 'Sovelluksen kirjasimet', 'IP-osoitteesi ja selaimesi tyypin'],
            ['OpenStreetMapin karttalaattapalvelimet', 'Matkan sivun kartta', 'IP-osoitteesi, selaimesi tyypin ja kartta-alueet, joita katsot'],
            ['ThemeParks.wiki', 'Matkan huvipuistokohteen reaaliaikaiset jonotusajat, esitysajat ja aukioloajat', 'IP-osoitteesi, selaimesi tyypin ja sen, mikä puisto kohde on'],
            ['Photon by Komoot, Open-Meteo ja Wikipedia', 'Kaupunkihaku, aikavyöhyke ja otsikkokuva, kun kirjoitat kaupungin suunnittelutyökaluun', 'Kirjoittamasi kaupungin nimen ja IP-osoitteesi.'],
            ['flagcdn.com', 'Lippukuvat', 'IP-osoitteesi ja sen, mitä lippuja näytetään'],
            ['Wikimedian kuvapalvelimet', 'Matkakohteiden kuvat', 'IP-osoitteesi ja sen, mitä kuvia näytetään'],
            ['Aviasalesin kuvapalvelin', 'Lentoyhtiöiden logot lentokorteissa', 'IP-osoitteesi ja lentoyhtiön koodin'],
            ['Google Mapsin tai verkon kautta löydettyjen paikkakuvien palvelimet sekä Googlen kuvapalvelin, jolla profiilikuvasi on', 'Nämä kuvat, jotka ladataan sieltä, missä ne on julkaistu', 'IP-osoitteesi ja sen, mikä kuva ladataan'],
        ]),
        { type: 'p', text: 'Nämä palvelimet voivat asettaa omia evästeitään omilla verkkotunnuksillaan. Trippy ei voi lukea niitä.' },
        { type: 'subheading', text: 'Kalenterisovelluksesi' },
        { type: 'p', text: 'Jos otat kalenterilinkin käyttöön, kalenterisovellus tai -palvelu, jolla tilaat kalenterin, esimerkiksi Applen Kalenteri tai Google Kalenteri, hakee matkatapahtumasi linkistä. Se saa sen, mitä kalenterissa näkyy: päivät, kohteet, majoitukset, lennot ja muut siirtymät paikkoineen, aikoineen ja huomioineen, ja varausnumerot vain, jos olet kytkenyt ne päälle. Sovellus tai palvelu käsittelee niitä omien ehtojensa mukaan. Trippy tallentaa vain sen, milloin linkki viimeksi luettiin.' },
        { type: 'subheading', text: 'Linkit, joita päätät seurata' },
        { type: 'p', text: 'Matkan sivulla on linkkejä palveluihin Booking.com, Trip.com, Skyscanner, Google Search, Google Maps ja Rome2Rio. Ne ovat tavallisia linkkejä muille sivustoille: niissä ei ole kumppanikoodia, eikä Trippy ansaitse mitään, kun seuraat linkkiä tai teet varauksen sen takana. Mitään ei lähetetä, ennen kuin painat linkkiä. Linkki vie silloin mukanaan sen, mitä haku tarvitsee, esimerkiksi majoituksen tai kaupungin nimen, päivämääräsi, aikuisten määrän tai karttakoordinaatit. Siihen, mitä teet noilla sivustoilla, sovelletaan niiden tietosuojakäytäntöjä, ei tätä.' },
        { type: 'subheading', text: 'Muut luovutukset' },
        { type: 'p', text: 'Voimme luovuttaa henkilötietoja ilman suostumustasi, kun PDPA tai muu laki vaatii sitä tai sallii sen, esimerkiksi tuomioistuimen määräyksen tai Singaporen viranomaisen lainmukaisen pyynnön perusteella. Jos Trippy joskus siirtyisi uudelle ylläpitäjälle, tietosi siirtyisivät hänelle tämän käytännön mukaisesti, ja kertoisimme siitä etukäteen, jotta voisit poistaa tilisi ensin.' },
      ],
    },
    {
      id: 'transfer',
      heading: 'Siirrot Singaporen ulkopuolelle',
      blocks: [
        { type: 'p', text: 'Trippyllä ei ole omia palvelimia. Tietokanta, kirjautumispalvelu ja tallennetut kuvat sijaitsevat Singaporessa, Supabasen palvelussa Amazon Web Servicesin Singaporen alueella. Tilisi, profiilisi ja matkasi säilytetään siellä, joten tämä osio ei koske niitä.' },
        { type: 'p', text: 'Tämä osio koskee Singaporen ulkopuolisia palveluja: tekoälymalleja (Google ja varalla Mistral), kuvahakupalveluja, lasien lisäosan reittipalveluja (Geoapify, Google ja Transitous) sekä karttojen ja fonttien palvelimia. Niiden järjestelmät voivat olla muissa maissa, esimerkiksi Yhdysvalloissa ja Euroopan unionin maissa.' },
        { type: 'p', text: 'PDPA sallii henkilötietojen lähettämisen Singaporen ulkopuolelle vain, jos huolehdimme asianmukaisin toimin siitä, että tietoja suojataan siellä PDPA:han verrattavalla tasolla, ellei jokin laissa säädetty poikkeus sovellu. Niiden palveluntarjoajien osalta, jotka saavat matkapyyntösi, eli Googlen ja Mistralin, nojaamme ehtoihin, joihin nämä palveluntarjoajat ovat sitoutuneet, sekä siihen, että siirto on välttämätön sen tekemiseksi, mitä pyysit Trippyä tekemään. Maksuttomalla tasolla Googlen ehdot sallivat sen käyttää lähetettyjä tietoja tuotteidensa parantamiseen, kuten osio [Tekoälymallit ja Googlen maksuton taso](#/privacy/ai-models) kertoo. Emme voi luvata, että jokaisessa palveluntarjoajan käyttämässä maassa on PDPA:n kaltainen laki.' },
        { type: 'p', text: 'Kuva-, paikka- ja reitityspalvelut saavat paikkojen nimiä ja karttakoordinaatteja, eikä mukana ole mitään, mistä tilisi voisi tunnistaa. Jos pyydät laseilla reittiä, lähtöpaikkaa tai joukkoliikenneyhteyttä Directions-asetuksen ollessa päällä, karttakoordinaatteihin kuuluu puhelimesi senhetkinen sijainti. Kävely- tai ajoreittiä varten se lähetetään kohteen sijainnin kanssa Geoapifylle, joka kertoo palvelujensa sijaitsevan Euroopan unionin datakeskuksissa. Joukkoliikenneyhteyttä varten se lähetetään Googlelle ja, jos Google ei anna yhteyttä, Transitousille, joka on yhteisön palvelu. Nojaamme siihen, että siirto on välttämätön sen tekemiseksi, mitä pyysit Trippyä tekemään. SIM- ja datavaihtoehdoissa verkkohakupalvelut saavat kohdemaan sekä matkapuhelinoperaattorisi ja liittymäsi, jos olet antanut ne, eikä näissäkään ole mitään, mistä tilisi voisi tunnistaa.' },
        { type: 'p', text: 'Jos yhdistät iCloud-kalenterin, matkatapahtumasi, Apple ID -tunnuksesi ja sovelluskohtainen salasana lähetetään Applelle, jonka järjestelmät voivat olla Singaporen ulkopuolella. Nojaamme siihen, että siirto on välttämätön sen tekemiseksi, mitä pyysit Trippyä tekemään, ja Apple säilyttää kalenteria oman iCloud-tilisi ehtojen mukaisesti. Kalenterisovellus, joka lukee kalenterilinkkiäsi, hakee tapahtumat sinne, missä kyseinen sovellus tai palvelu toimii.' },
        { type: 'p', text: 'Jos pyydät, kerromme, mitä tiedämme siitä, missä palveluntarjoaja säilyttää tietojasi ja mitkä ehdot sitä sitovat.' },
        { type: 'p', text: 'Fontit, karttalaatat, liput ja kuvat oma selaimesi hakee suoraan niiden palvelimilta, jotka voivat olla missä päin maailmaa tahansa. Nämä palvelimet näkevät IP-osoitteesi ja käsittelevät sitä omien tietosuojakäytäntöjensä mukaan.' },
      ],
    },
    {
      id: 'shared-links',
      heading: 'Jakolinkit ja yhteiskäyttäjät',
      blocks: [
        {
          type: 'defs',
          rows: [
            { term: 'Jakolinkki', text: ['Kuka tahansa, jolla on linkki, voi lukea matkan kirjautumatta. Hän näkee otsikon, päivämäärät, matkustajien määrän, valuutan, jokaisen majoituksen nimen, alueen ja hintaluokan sekä päivät aktiviteetteineen.', 'Hän ei näe lentoja, varausnumeroita, varauksen hallintalinkkejä, majoitusten osoitteita, varausten muistilistaa, matkapyyntöäsi eikä nimeäsi. Linkki lakkaa toimimasta 7 päivän kuluttua sen luomisesta tai aiemmin, jos painat Stop sharing. Voit luoda uuden linkin milloin tahansa.'] },
            { term: 'Yhteiskäyttäjä', text: ['Sähköpostiosoitteella kutsumasi henkilö näkee kirjautuneena koko matkan. Siihen kuuluvat lennot, majoitukset ja matkalla mahdollisesti olevat varausnumerot sekä itse matkapyyntö huomioineen, ruokavalioineen ja seurueen passeineen. Muokkaaja voi myös muuttaa suunnitelmaa. Kutsuttu näkee kutsun ja oman roolinsa.', 'Voit poistaa yhteiskäyttäjän milloin tahansa matkan sivulla.'] },
            { term: 'Kalenterilinkki', text: 'Tämä on erillinen, kalenterisovellusta varten tehty linkki, joka otetaan käyttöön asetuksissa (Settings) kohdassa Calendar. Kuka tahansa, jolla se on, voi lukea meneillään olevien ja tulevien matkojesi tapahtumat kirjautumatta, myös lennot ja majoitusten osoitteet. Sama linkki antaa Trippyn Even Realities -lasien lisäosalle myös viimeisten 14 päivän aikana päättyneiden matkojen nimet, päivämäärät ja suunnitelman sekä tiedon siitä, valitsitko celsius- vai fahrenheitasteet; lisäosa säilyttää kopion puhelimesi Even-sovelluksessa. Jos lisäät Trippy-kortin lasien Dashboardiin, myös Even-sovellus säilyttää linkin ja lähettää sen puhelimesi aikavyöhykkeen kanssa Trippylle noin 5 minuutin välein kortin hakemiseksi, myös lisäosan ollessa suljettuna. Kortissa on vain aikoja, otsikoita, paikannimiä ja vielä varaamatta olevat asiat, ei koskaan varausnumeroita. Trippy ei tallenna aikavyöhykettä. Varausnumerot jätetään pois, ellet kytke niitä päälle. Linkki ei vanhene: se toimii, kunnes nollaat sen tai poistat sen käytöstä.' },
            { term: 'Sinulle jaettu matka', text: 'Se kuuluu sille, joka sen jakoi. Hän päättää, kuinka kauan se on olemassa ja kuka muu sen näkee.' },
          ],
        },
      ],
    },
    {
      id: 'on-device',
      heading: 'Evästeet ja tallennus laitteellasi',
      blocks: [
        { type: 'p', text: 'Trippy ei aseta evästeitä. Niiden sijaan se käyttää selaimesi omaa tallennustilaa, joka pysyy laitteellasi ja jota ei lähetetä jokaisen pyynnön mukana evästeen tapaan. Mitään siitä ei käytetä mainontaan eikä sinun seuraamiseesi muilla sivustoilla.' },
        facts(['Poistuu, kun:'], [
            ['Kirjautumisistunto', 'Pitää sinut kirjautuneena käyntien välillä', 'Kirjaudut ulos'],
            ['Asetukset', 'Muistaa näkymän, teeman, liikkeen, kielen ja yksiköt', 'Tyhjennät sivuston tiedot selaimestasi'],
            ['Profiilin tiivistelmä', 'Sovellus voi avautua nimelläsi, kotikaupungillasi, valuutallasi ja passisi maalla ennen kuin palvelin vastaa', 'Kirjaudut ulos'],
            ['Verkottomat matkat: enintään 5 viimeisintä matkaa, matkaluettelo ja yhteenvetokortit', 'Voit lukea suunnitelmaa ilman verkkoyhteyttä', 'Kirjaudut ulos tai tyhjennät ne asetuksissa (Settings) kohdassa Data'],
            ['Rastit ja paikkakuntaryhmät', 'Muistaa, mitä olet rastinut kullakin matkalla', 'Poistat kaikki matkasi asetuksissa tai tyhjennät sivuston tiedot'],
            ['iCloud-kalenterin merkintä', 'Muistaa, että tällä tilillä on iCloud-kalenterin yhteys, jotta sovellus voi pyytää kalenterin päivittämistä', 'Katkaiset yhteyden tai kirjaudut ulos'],
            ['Tuonnin luonnos', 'Säilyttää liittämäsi suunnitelman, kunnes tuonti on valmis', 'Se vanhenee, tai kirjaudut ulos'],
            ['Keskeneräinen matkapyyntö', 'Säilyttää suunnittelutyökalun vastaukset, kun siirryt vaiheesta toiseen', 'Suljet välilehden'],
            ['Sovelluksen tiedostot', 'Service worker säilyttää sovelluksesta kopion, jotta se aukeaa ilman verkkoa', 'Tyhjennät sivuston tiedot tai poistat asennetun sovelluksen'],
        ]),
        { type: 'p', text: 'Tilin poistaminen asetuksissa tyhjentää myös sen, mitä Trippy säilyttää sillä laitteella, jolla poiston teet.' },
        { type: 'p', text: 'Koska sovellus tarvitsee tätä tallennustilaa toimiakseen, sille ei ole suostumusikkunaa. Voit tyhjentää sen milloin tahansa selaimesi asetuksista. Sen jälkeen Trippy pyytää sinua kirjautumaan uudelleen.' },
      ],
    },
    {
      id: 'booking-links',
      heading: 'Varauslinkit',
      blocks: [
        { type: 'p', text: 'Majoitus- ja lentokorteissa on linkkejä varaus- ja hakusivustoille. Ne ovat tavallisia linkkejä muille sivustoille. Niissä ei ole kumppanikoodia, kukaan ei maksa niistä Trippylle, eikä Trippy saa palkkiota, kun teet varauksen. Trippy ei itse myy eikä varaa mitään.' },
        { type: 'p', text: 'Linkki vie mukanaan vain sen, mitä haku tarvitsee, esimerkiksi majoituksen tai kaupungin nimen, päivämääräsi ja aikuisten määrän. Siinä ei ole nimeäsi, sähköpostiosoitettasi eikä tilisi tunnistetta.' },
        { type: 'p', text: 'Kun avaat varauslinkin, Trippy kirjaa vianmäärityslokeihinsa, että linkki kyseiselle varaussivustolle avattiin kyseiseltä matkalta.' },
      ],
    },
    {
      id: 'children',
      heading: 'Lapset ja nuoret',
      blocks: [
        { type: 'p', text: 'Trippy on tehty aikuisille, jotka suunnittelevat omia matkojaan. Sitä ei ole suunnattu lapsille, ja se vaatii Google-tilin, jonka Google tarjoaa vasta tietystä vähimmäisiästä alkaen.' },
        { type: 'p', text: 'Jos olet alle 18-vuotias, käytä Trippyä vain sellaisen vanhemman tai huoltajan suostumuksella, joka on lukenut tämän käytännön. Singaporen tietosuojaviranomainen (Personal Data Protection Commission) katsoo, että 13 vuotta täyttänyt nuori voi yleensä antaa suostumuksen itse, jos hän ymmärtää, mihin suostuu, ja että alle 13-vuotiaan lapsen puolesta suostumuksen antaa vanhempi tai huoltaja. Emme tietoisesti kerää henkilötietoja alle 13-vuotiailta lapsilta.' },
        { type: 'p', text: 'Jos uskot, että lapsi on antanut meille henkilötietoja ilman tällaista suostumusta, kirjoita tietosuojavastaavallemme, niin poistamme ne: {dpoEmail}.' },
      ],
    },
    {
      id: 'breach',
      heading: 'Jos tapahtuu tietoturvaloukkaus',
      blocks: [
        { type: 'p', text: 'Jos meillä on syytä uskoa, että hallussamme oleviin henkilötietoihin on päästy käsiksi tai niitä on luovutettu, kopioitu, muutettu, kadotettu tai poistettu luvatta, arvioimme, onko loukkaus sellainen, josta PDPA vaatii ilmoittamaan. Teemme arvion nopeasti ja joka tapauksessa 30 päivän kuluessa siitä, kun saimme asiasta tiedon. Jos jokin palveluntarjoajistamme kertoo meille loukkauksesta omalla puolellaan, toimimme samoin siitä hetkestä, kun saamme tiedon.' },
        { type: 'p', text: 'Loukkauksesta on ilmoitettava, kun se aiheuttaa tai todennäköisesti aiheuttaa merkittävää haittaa niille, joita se koskee, tai kun se koskee vähintään 500:aa ihmistä. Silloin ilmoitamme siitä Singaporen tietosuojaviranomaiselle (Personal Data Protection Commission) niin pian kuin se on käytännössä mahdollista ja viimeistään 3 kalenteripäivän kuluttua arvion tekemisestä. Jos merkittävä haitta on todennäköinen, ilmoitamme myös jokaiselle, jota loukkaus koskee, niin pian kuin se on käytännössä mahdollista hänen tilinsä sähköpostiosoitteeseen ja kerromme, mitä tapahtui, mitä tietoja asia koski ja mitä hän voi tehdä. Laki ei vaadi ilmoittamaan asianosaisille, jos loukkauksen jälkeen tehdyt toimet tai tietojen aiempi suojaus, kuten salaus, tekevät merkittävän haitan epätodennäköiseksi tai jos tietosuojaviranomainen tai lainvalvontaviranomainen määrää, ettei ilmoitusta tehdä.' },
      ],
    },
    {
      id: 'changes',
      heading: 'Tämän käytännön muutokset',
      blocks: [
        { type: 'p', text: 'Päivitämme tätä käytäntöä, kun Trippy muuttaa sitä, mitä se kerää, miten se käyttää tietoja tai kuka niitä saa, ja kun laki muuttuu. Otsikon alla oleva päivämäärä on viimeisimmän version päivämäärä.' },
        { type: 'p', text: 'Merkittävästä muutoksesta, kuten uudesta käyttötarkoituksesta, uudesta tietoryhmästä tai uudesta palveluntarjoajasta, joka saa henkilötietoja, julkaisemme ilmoituksen sovelluksessa tai tällä sivulla ennen kuin muutos tulee voimaan. Jos muutos vaatii suostumuksesi, pyydämme sitä. Emme pidä sitä, että jatkat Trippyn käyttöä, suostumuksena uuteen käyttötarkoitukseen.' },
        { type: 'p', text: 'Tämä käytäntö on kirjoitettu englanniksi, ja se voidaan tarjota muilla kielillä lukemisen helpottamiseksi. Jos käännös poikkeaa englanninkielisestä tekstistä, englanninkielinen teksti on ratkaiseva.' },
      ],
    },
    {
      id: 'complaints',
      heading: 'Kysymykset ja valitukset',
      blocks: [
        { type: 'p', text: 'Jos sinulla on kysyttävää tästä käytännöstä tai jos olemme mielestäsi käsitelleet henkilötietojasi väärin, kerro siitä ensin meille, jotta voimme korjata asian. Kirjoita tietosuojavastaavallemme: {dpoEmail}.' },
        { type: 'p', text: 'Ilmoitamme, että olemme saaneet valituksesi, selvitämme asian ja annamme sinulle vastauksen, yleensä 30 päivän kuluessa.' },
        { type: 'p', text: `Jos et ole tyytyväinen vastaukseemme, voit valittaa Singaporen tietosuojaviranomaiselle (Personal Data Protection Commission of Singapore), joka valvoo PDPA:n noudattamista. Sen verkkosivusto on [pdpc.gov.sg](${PDPC}).` },
        { type: 'p', text: 'Muut Trippyn käyttöä koskevat säännöt ovat [käyttöehdoissamme](#/terms).' },
      ],
    },
  ],
};
