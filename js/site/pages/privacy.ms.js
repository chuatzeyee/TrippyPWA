// Dasar privasi, dalam Bahasa Melayu. A translation of privacy.en.js, which is the reference text and
// the one that governs if this one differs (the last paragraph of the section 'changes' says so).
// Same section ids, same blocks in the same order: when the English text changes, change this file
// with it. Names of controls in the app stay in English, because the app itself is in English, with
// a Malay gloss the first time one appears. The operator's name and the contact addresses come from
// js/data/site-info.js, never from here.

const PDPC = 'https://www.pdpc.gov.sg/';

/**
 * Definition rows from compact rows: the first cell is the term, the second its first line, and each
 * further cell a line that starts with its label.
 * @param {string[]} labels the labels of the third cell onwards
 * @param {string[][]} rows
 * @returns {import('../content.js').SiteBlock}
 */
const facts = (labels, rows) => ({
  type: 'defs',
  rows: rows.map(([term, first, ...more]) => ({ term, text: [sentence(first), ...more.map((cell, index) => `**${labels[index]}** ${sentence(cell)}`)] })),
});
/** A cell as a full sentence: it ends with a full stop. */
const sentence = (text) => (/[.?!]$/.test(text) ? text : `${text}.`);

/** @type {import('../content.js').SitePage} */
export default {
  title: 'Dasar privasi',
  intro: [
    'Dasar ini menerangkan data peribadi yang dikumpul oleh Trippy, sebabnya, tempat data itu disimpan, siapa lagi yang menerimanya, dan apa yang boleh anda lakukan mengenainya. Dasar ini ditulis berpandukan kewajipan di bawah Akta Perlindungan Data Peribadi 2012 (Personal Data Protection Act 2012) Singapura, yang kami sebut PDPA selepas ini.',
    'Trippy ialah perancang perjalanan percuma yang bersifat eksperimen, dikendalikan oleh seorang individu dan bukan oleh syarikat. Trippy tidak menjual tiket atau tempahan dan tidak memperoleh komisen daripada sesiapa. Anda log masuk dengan Google, menerangkan perjalanan anda, dan model AI menulis rancangan hari demi hari yang boleh anda sunting dan kongsi. Dalam dasar ini, "kami" bermaksud pengendali Trippy yang dinamakan dalam bahagian seterusnya, dan "anda" bermaksud orang yang menggunakannya.',
  ],
  sections: [
    {
      id: 'at-a-glance',
      heading: 'Sepintas lalu',
      blocks: [
        {
          type: 'cards',
          items: [
            { title: 'Anda log masuk dengan Google', text: 'Google memberi kami alamat e-mel, nama dan gambar profil anda. Trippy tidak mempunyai kata laluan sendiri untuk log masuk, jadi ia tidak pernah melihat atau menyimpan kata laluan yang anda gunakan untuk log masuk. Satu-satunya pengecualian ialah kata laluan khusus aplikasi Apple, yang disimpan oleh Trippy hanya jika anda memilih untuk memberikannya semasa menyambungkan Kalendar iCloud.' },
            { title: 'Model AI menulis rancangan anda', text: 'Apa yang anda taip dalam permintaan perjalanan, termasuk teks bebas, dihantar kepada Google Gemini pada peringkat percuma perkhidmatan Google, atau kepada Mistral jika Gemini gagal. Pada peringkat percuma, Google boleh menggunakannya untuk menambah baik produknya dan penyemak manusia boleh membacanya, jadi jangan masukkan butiran peribadi yang sensitif. Nama, alamat e-mel dan kewarganegaraan pasport anda tidak dihantar.' },
            { title: 'Tiada iklan dan tiada penjejakan', text: 'Trippy tidak meletakkan kuki dan tidak mempunyai skrip analitik, iklan atau piksel penjejak. Kami tidak menjual data peribadi, dan Trippy tidak memperoleh komisen daripada laman yang dipautnya.' },
            { title: 'Akaun anda disimpan di Singapura', text: 'Pangkalan data, perkhidmatan log masuk dan foto yang disimpan dihoskan di Singapura. Model AI, perkhidmatan carian foto serta hos peta dan fon berada di luar Singapura. Bahagian tentang pemindahan menerangkan maksudnya.' },
            { title: 'Anda menentukan siapa yang melihat perjalanan', text: 'Tiada pengguna lain yang dapat melihat sesuatu perjalanan sehingga anda menjemput seseorang melalui e-mel atau membuat pautan kongsi. Kedua-duanya boleh dibatalkan pada bila-bila masa, dan pautan kongsi berhenti berfungsi 7 hari selepas dibuat. Pentadbir kami boleh membaca perjalanan untuk membaiki kerosakan.' },
            { title: 'Anda boleh berhenti', text: 'Anda boleh memadam mana-mana perjalanan, atau kesemuanya, dalam aplikasi. Anda boleh memadam akaun anda sendiri dalam Settings (Tetapan), di bawah Account (akaun), dengan Delete my account (padam akaun saya). Bagi apa-apa yang tidak dapat dilakukan dalam aplikasi, tulis kepada wakil perlindungan data kami.' },
          ],
        },
        { type: 'p', text: 'Kad-kad di atas hanyalah ringkasan. Bahagian-bahagian di bawah ialah dasarnya.' },
      ],
    },
    {
      id: 'who-we-are',
      heading: 'Siapa yang bertanggungjawab atas data anda',
      blocks: [
        { type: 'p', text: 'Trippy ialah perkhidmatan percuma yang bersifat eksperimen, dikendalikan oleh seorang individu di Singapura dan bukan oleh syarikat. Trippy tidak menjual tiket atau tempahan, tidak menerima bayaran dan tidak memperoleh apa-apa jenis komisen. Pengendali menentukan sebab dan cara data peribadi anda digunakan, dan bertanggungjawab atasnya di bawah PDPA.' },
        {
          type: 'defs',
          rows: [
            { term: 'Pengendali', text: '{operator}' },
            { term: 'Hubungan am', text: '{contactEmail}' },
            { term: 'Alamat Trippy', text: '{siteUrl}' },
          ],
        },
      ],
    },
    {
      id: 'data-protection-contact',
      heading: 'Wakil perlindungan data kami',
      blocks: [
        { type: 'p', text: 'Seorang individu bertanggungjawab memastikan Trippy mematuhi PDPA. Soalan, permintaan dan aduan tentang data peribadi anda hendaklah dihantar kepada individu itu.' },
        { type: 'defs', rows: [{ term: 'Wakil perlindungan data', text: '{dpoEmail}' }] },
        { type: 'p', text: 'Anda juga boleh bertanya kepada individu itu tentang cara kami mengendalikan data peribadi secara am dan cara sesuatu aduan diuruskan, dan kami akan memberitahu anda.' },
        { type: 'p', text: 'Jika boleh, tulis daripada alamat e-mel yang anda gunakan untuk log masuk. Dengan itu kami dapat mengesahkan bahawa permintaan itu memang daripada anda tanpa perlu meminta maklumat lanjut tentang diri anda.' },
      ],
    },
    {
      id: 'what-we-collect',
      heading: 'Apa yang kami kumpul dan sebabnya',
      blocks: [
        { type: 'p', text: 'Data peribadi sampai kepada Trippy melalui tiga cara: Google menghantarnya apabila anda log masuk, anda menaipnya, atau pelayar anda dan pelayan kami merekodkannya semasa aplikasi berjalan. Setiap jenis disenaraikan di bawah bersama sumbernya, kegunaannya dan tempat data itu disimpan.' },
        facts(['Daripada:', 'Digunakan untuk:', 'Disimpan:'], [
            ['Identiti akaun', 'Alamat e-mel, nama penuh, alamat gambar profil, id akaun dan token log masuk anda', 'Google, apabila anda menekan Sign in with Google (log masuk dengan Google)', 'Membolehkan anda log masuk, memaparkan nama dan gambar anda dalam aplikasi, menunjukkan akaun yang sedang anda gunakan, dan memadankan jemputan perjalanan dengan alamat e-mel anda', 'Dalam perkhidmatan log masuk kami di Supabase. Sesi log masuk turut disimpan dalam pelayar anda supaya anda kekal log masuk.'],
            ['Profil', 'Nama paparan, bandar dan negara tempat tinggal, sama ada anda mengembara sepenuh masa, mata wang anda, kewarganegaraan pasport, syarikat telekomunikasi dan pelan mudah alih anda, dan sama ada akaun itu akaun biasa atau akaun pentadbir', 'Anda, dalam langkah profil dan dalam Settings (Tetapan). Syarikat telekomunikasi dan pelan mudah alih juga boleh diisi pada halaman perjalanan. Nama paparan anda bermula dengan nama pada akaun Google anda. Jenis akaun ditetapkan oleh kami.', 'Menyapa anda, merancang dari tempat anda bertolak, format nombor dan tarikh, memaparkan harga dalam mata wang anda, panduan kemasukan serta visa bagi pasport yang anda pegang, dan membandingkan perayauan (roaming) pada pelan anda sendiri dengan cara lain untuk mendapatkan data mudah alih semasa perjalanan', 'Dalam pangkalan data kami di Supabase. Satu ringkasan disimpan dalam pelayar anda supaya aplikasi dibuka dengan cepat. Apabila anda meminta pilihan SIM dan data (SIM and data) untuk sesuatu perjalanan, syarikat telekomunikasi dan pelan itu juga disimpan bersama perjalanan tersebut, dan orang yang anda jemput ke perjalanan itu boleh melihatnya.'],
            ['Pilihan paparan', 'Paparan, tema, gerakan, bahasa, unit jam dan suhu, suis pada halaman perjalanan', 'Pilihan anda dalam aplikasi', 'Mengingati rupa dan gelagat aplikasi yang anda suka', 'Dalam pelayar anda. Jika penyegerakan pilihan dihidupkan, juga dalam profil anda di pangkalan data kami supaya peranti anda yang lain sepadan.'],
            ['Permintaan perjalanan', 'Destinasi, tarikh atau musim, hari cuti dan hari bekerja, bilangan pengembara, belanjawan harian, pilihan penginapan dan penerbangan, pengangkutan, minat dan gaya mengembara, bandar berlepas, bandar dan negara tempat tinggal anda yang disalin daripada profil, dan pasport yang digunakan oleh kumpulan anda', 'Anda, dalam perancang perjalanan', 'Menulis rancangan dan kad syarat kemasukan', 'Dalam pelayar anda semasa anda merancang, kemudian dalam pangkalan data kami bersama perjalanan itu dan bersama setiap larian penulis rancangan'],
            ['Tempahan yang anda pilih untuk tambah', 'Alamat hotel dan tarikh daftar masuk, nombor penerbangan, laluan dan masa, dan dalam rancangan yang diimport, apa-apa nombor rujukan tempahan dan pautan urus tempahan yang terkandung di dalamnya', 'Anda, dalam perancang perjalanan atau dengan menampal rancangan untuk diimport', 'Menyusun rancangan mengikut apa yang sudah anda tempah, dan memaparkannya pada halaman perjalanan', 'Dalam pangkalan data kami bersama perjalanan itu'],
            ['Teks bebas', 'Catatan, perkara yang mesti dibuat, perkara yang mahu dielakkan, hasil carian yang ditampal dan keperluan pemakanan', 'Anda, jika anda memilih untuk menulisnya', 'Membentuk rancangan, contohnya memilih restoran yang menepati keperluan pemakanan', 'Dalam pangkalan data kami bersama permintaan perjalanan'],
            ['Rancangan', 'Hari, aktiviti, tempat, alamat, masa, kos, penerbangan, tempat menginap, senarai semak tempahan dan kredit foto', 'Model AI, suntingan anda, suntingan orang yang anda jemput, atau rancangan yang anda import', 'Halaman perjalanan, papan pemuka, kad taklimat dan eksport PDF', 'Dalam pangkalan data kami. Salinan perjalanan terbaru anda disimpan dalam pelayar untuk kegunaan tanpa sambungan.'],
            ['Kolaborator', 'Alamat e-mel setiap orang yang anda jemput, sama ada mereka boleh melihat atau menyunting, dan id akaun mereka sebaik sahaja mereka membuka perjalanan itu', 'Anda, tentang orang lain', 'Memberi orang itu akses kepada satu perjalanan apabila mereka log masuk dengan alamat tersebut', 'Dalam pangkalan data kami bersama perjalanan itu'],
            ['Pautan kongsi', 'Kod rawak bagi setiap perjalanan yang anda kongsi, dengan siapa yang membuatnya dan bila', 'Dibuat apabila anda menekan Share (kongsi)', 'Membolehkan sesiapa yang mempunyai pautan itu membaca salinan ringkas perjalanan tanpa log masuk', 'Dalam pangkalan data kami, sehingga pautan itu berhenti berfungsi 7 hari selepas dibuat'],
            ['Pautan kalendar', 'Kod rawak yang membentuk pautan peribadi ke perjalanan anda, sama ada nombor rujukan tempahan dipaparkan di dalamnya, dan bila kali terakhir aplikasi kalendar membacanya', 'Dibuat apabila anda menekan Set up my calendar (sediakan kalendar saya) dalam Settings', 'Membolehkan aplikasi kalendar membaca perjalanan semasa dan akan datang anda tanpa log masuk, dan mengemas kini dirinya sendiri. Pautan yang sama membolehkan pemalam Trippy untuk cermin mata Even Realities membaca perjalanan anda, termasuk tajuk, tarikh dan rancangan perjalanan yang tamat dalam 14 hari lepas, dan sama ada anda memilih Celsius atau Fahrenheit; pemalam itu menyimpan satu salinan dalam aplikasi Even pada telefon anda. Jika anda menambah kad Trippy pada Dashboard cermin mata, aplikasi Even turut menyimpan pautan itu dan menghantarnya, bersama zon waktu telefon anda, kepada Trippy kira-kira setiap 5 minit untuk mendapatkan kad, juga semasa pemalam ditutup. Kad itu hanya mengandungi masa, tajuk, nama tempat dan perkara yang belum ditempah, tidak sekali-kali nombor rujukan tempahan. Trippy tidak menyimpan zon waktu itu. Sesiapa yang mempunyai pautan itu boleh membacanya. Nombor rujukan tempahan tidak disertakan melainkan anda menghidupkannya.', 'Dalam pangkalan data kami, sehingga anda menetapkan semula pautan itu atau mematikannya'],
            ['Sambungan Kalendar iCloud', 'Alamat e-mel Apple ID anda dan kata laluan khusus aplikasi yang anda buat di Apple, bila anda bersetuju kedua-duanya disimpan, alamat kalendar Trippy dalam akaun iCloud anda, rekod acara yang ditulis ke dalamnya, dan masa percubaan terbaharu anda untuk menyambung', 'Anda, apabila anda menekan Connect iCloud Calendar (sambungkan Kalendar iCloud) dalam Settings', 'Hanya untuk menulis perjalanan anda ke dalam kalendar bernama Trippy dalam akaun iCloud anda dan memastikannya sentiasa terkini. Kata laluan khusus aplikasi tidak terhad kepada kalendar: ia juga boleh mencapai mel dan kenalan iCloud anda. Trippy menggunakannya untuk kalendar itu sahaja. Jangan sekali-kali berikan kata laluan utama Akaun Apple anda kepada Trippy.', 'Dalam pangkalan data kami. Kata laluan itu disimpan dalam bentuk tersulit dan tidak pernah dihantar semula ke pelayar anda. Apple ID dan kata laluan itu dipadam apabila anda memutuskan sambungan atau memadam akaun anda. Anda juga boleh membuang sendiri kata laluan itu di [account.apple.com](https://account.apple.com), di bawah Sign-In and Security, App-Specific Passwords.'],
            ['Suntingan melalui sembang', 'Mesej yang anda taip kepada penyunting jadual perjalanan, sehingga 500 aksara, dan hari-hari perjalanan yang berkenaan', 'Anda, pada halaman perjalanan', 'Mengubah aktiviti melalui sembang', 'Tidak disimpan oleh Trippy. Mesej itu dihantar kepada model AI dan jawapannya dipulangkan ke halaman anda. Penyedia model mengendalikannya mengikut termanya sendiri.'],
            ['Tanda semak', 'Perkara yang anda tandakan dalam persediaan perjalanan, senarai semak tempahan dan syarat kemasukan', 'Ketikan anda pada halaman perjalanan', 'Mengingati apa yang sudah anda selesaikan', 'Dalam pelayar anda sahaja. Ia tidak pernah dihantar ke pelayan kami.'],
            ['Kiraan penggunaan', 'Bilangan permintaan sembang dan permintaan pilihan lain yang dibuat oleh akaun anda setiap hari, dan rekod setiap larian penulisan rancangan dengan statusnya serta apa-apa ralat', 'Pelayan kami, apabila anda menggunakan ciri tersebut', 'Had harian yang membolehkan perkhidmatan ini kekal percuma, dan menyambung semula rancangan yang terganggu', 'Dalam pangkalan data kami'],
            ['Log diagnostik', 'Mesej ralat dan amaran, fail dan baris tempat kerosakan berlaku, id akaun anda, id perjalanan, jenis pelayar anda dan masanya. Amaran tentang carian yang gagal boleh mengandungi nama tempat atau kata carian. Sesetengah entri merekodkan bahawa pautan tempahan telah dibuka, bersama perjalanan dan laman tempahannya.', 'Pelayar anda dan pelayan kami, secara automatik', 'Mencari dan membaiki kerosakan', 'Dalam pangkalan data kami sehingga satu tahun, dan hanya boleh dibaca oleh akaun yang mempunyai peranan pentadbir'],
            ['Kebenaran pemberitahuan', 'Sama ada anda membenarkan Trippy memberitahu anda apabila rancangan siap', 'Jawapan anda kepada pertanyaan pelayar', 'Memaparkan pemberitahuan pada peranti itu semasa Trippy terbuka dalam tab atau di latar belakang', 'Dalam pelayar anda sahaja. Trippy tidak menghantar mesej tolak dan tidak menyimpan rekod kebenaran itu pada pelayannya.'],
        ]),
        { type: 'subheading', text: 'Apa yang kami tidak kumpul' },
        {
          type: 'list',
          items: [
            'Nombor pasport, nombor kad pengenalan, tarikh lahir atau butiran kad pembayaran. Trippy tidak pernah memintanya. Kewarganegaraan pasport ialah nama negara, bukan nombor dokumen.',
            'Foto daripada anda. Tiada ciri muat naik. Foto perjalanan dicari oleh pelayan kami berdasarkan nama tempat dalam rancangan.',
            'Lokasi tepat anda. Laman web Trippy bertanya kepada peranti anda di mana anda berada di satu tempat sahaja: peta permainan bagi hentian taman tema, selepas anda mengetik di situ untuk laluan berjalan kaki ke sesuatu permainan. Pelayar anda meminta kebenaran anda dahulu. Semasa peta itu terbuka, kedudukan itu kekal pada peranti anda, kecuali setiap laluan yang anda minta menghantarnya sekali, bersama tempat permainan itu, kepada pelayan Trippy, yang menyampaikan kedua-duanya kepada Geoapify untuk laluan berjalan kaki dan tidak menyimpan atau merekodkannya. Menutup peta itu menamatkan bacaan kedudukan. Pemalam Trippy untuk cermin mata Even Realities boleh menunjukkan jarak dan arah ke satu hentian dalam perjalanan anda, dan hanya selepas anda menghidupkan Location (lokasi) dalam pemalam itu. Telefon anda kemudian memberikan kedudukannya kepada pemalam melalui aplikasi Even, dan pemalam itu mengira jarak pada telefon. Kedudukan itu meninggalkan telefon hanya apabila anda juga telah menghidupkan Directions (arah) dalam pemalam itu dan anda menekan pada cermin mata untuk meminta laluan, tempat bermulanya perjalanan yang dirancang atau arah pengangkutan awam. Setiap permintaan sedemikian menghantar kedudukan telefon anda pada saat itu (apabila telefon tidak dapat membaca kedudukannya: kedudukan terakhir yang dibacanya dalam sejam yang lalu, yang disimpan dalam ingatan sahaja, atau jika tiada, tempat hentian sebelumnya dalam rancangan anda) dan kedudukan hentian kepada satu fungsi pelayan Trippy. Bagi laluan berjalan kaki atau memandu, dan untuk mencari sesuatu tempat, fungsi itu menyampaikannya kepada Geoapify, perkhidmatan penghalaan yang menggunakan data OpenStreetMap, dan mengembalikan laluan itu kepada cermin mata. Bagi arah pengangkutan awam, fungsi itu menyampaikannya kepada Google (Routes API), dan kepada Transitous, perkhidmatan jadual waktu kendalian komuniti, apabila Google tidak memberi laluan. Trippy tidak menyimpan atau mencatat dalam log mana-mana kedudukan itu, dan tidak menghantar nama, akaun, pautan atau alamat telefon anda kepada perkhidmatan-perkhidmatan ini bersamanya. Geoapify menyatakan bahawa ia secara amnya menyimpan data sesuatu permintaan yang berjaya tidak lebih daripada 24 jam. Transitous menyatakan bahawa ia menyimpan log permintaan, yang mengandungi titik mula dan titik akhir perjalanan yang diminta, sehingga dua hari. Google memproses apa yang diterimanya di bawah termanya sendiri. Apabila laluan itu menuju ke tempat bermulanya cara perjalanan yang dirancang (perhentian bas, stesen, jeti), permintaan itu membawa nama tempat menaiki itu seperti yang tertulis dalam rancangan anda dan jenis pengangkutannya sebagai ganti kedudukan hentian, dan Geoapify mencari tempat itu berhampiran telefon anda. Semasa halaman Route dibuka pada cermin mata, telefon membaca kedudukannya setiap beberapa saat, supaya ada kedudukan terkini apabila anda meminta laluan dan untuk mengikuti kemajuan anda di sepanjang laluan itu; bacaan itu kekal pada telefon. Untuk mengehadkan penggunaan, Trippy menyimpan selama satu hari kiraan permintaan laluan bagi setiap akaun: akaun dan masanya, tidak sekali-kali kedudukan. Aplikasi Even mengendalikan kedudukan itu di bawah dasar privasi Even Realities sendiri.',
            'Pembayaran. Trippy percuma, tiada apa-apa yang dibeli atau ditempah melaluinya, dan ia tidak memperoleh komisen daripada laman yang dipautnya.',
          ],
        },
        { type: 'subheading', text: 'Butiran sensitif dalam teks bebas' },
        { type: 'p', text: 'Ruang keperluan pemakanan dan ruang catatan menerima apa sahaja yang anda taip. Keperluan pemakanan boleh mendedahkan sesuatu tentang kesihatan atau agama anda. Apa-apa yang anda tulis di situ disimpan bersama perjalanan dan dihantar kepada model AI tepat seperti yang ditaip, pada peringkat percuma perkhidmatan Google, dan di situ Google boleh menggunakannya untuk menambah baik produknya dan penyemak manusia boleh membacanya. Jangan masukkan butiran peribadi yang sensitif dalam ruang teks bebas. Tulis hanya apa yang diperlukan oleh rancangan, dan jangan masukkan nama, nombor pengenalan dan nombor pasport, atau apa-apa tentang kesihatan atau agama anda yang tidak diperlukan oleh rancangan. Bahagian [Model AI dan peringkat percuma Google](#/privacy/ai-models) menerangkannya dengan lebih lanjut.' },
        { type: 'subheading', text: 'Data teknikal yang dilihat oleh perkhidmatan lain' },
        { type: 'p', text: 'Apabila pelayar anda memuatkan Trippy, ia turut mengambil fon, jubin peta, bendera, logo dan foto daripada hos lain. Setiap hos itu melihat alamat IP dan jenis pelayar anda, sama seperti mana-mana laman web. Semuanya disenaraikan di bawah [Siapa yang menerima data anda](#/privacy/service-providers).' },
      ],
    },
    {
      id: 'ai-models',
      heading: 'Model AI dan peringkat percuma Google',
      blocks: [
        { type: 'note', title: 'Jangan masukkan butiran peribadi yang sensitif dalam ruang teks bebas', text: [
          'Trippy menghantar permintaan perjalanan dan rancangan anda kepada model Gemini Google pada peringkat percuma perkhidmatan Google. Pada peringkat percuma, Google boleh menggunakan apa yang dihantar untuk menambah baik produknya, dan penyemak manusia boleh membacanya.',
          'Jangan masukkan butiran peribadi yang sensitif dalam ruang teks bebas: jangan tulis apa-apa tentang kesihatan atau agama anda, atau nombor pengenalan atau nombor pasport.',
        ] },
        { type: 'p', text: 'Trippy dapat digunakan secara percuma kerana ia berjalan pada peringkat percuma perkhidmatan Gemini Google. Terma Google bagi peringkat itu berbeza daripada terma berbayarnya: Google boleh menggunakan gesaan yang diterimanya dan jawapan yang diberikan oleh model untuk menambah baik produknya, dan orang yang menyemak bahan itu bagi pihak Google boleh membacanya. Trippy tidak dapat mematikan perkara ini. Jika Gemini gagal, rancangan ditulis oleh model daripada Mistral AI, mengikut terma Mistral sendiri.' },
        { type: 'subheading', text: 'Apa yang dihantar' },
        {
          type: 'defs',
          rows: [
            { term: 'Apabila rancangan ditulis', text: 'Permintaan perjalanan: destinasi, tarikh, hari cuti, bilangan pengembara, belanjawan, bandar berlepas dan negara tempat tinggal, pilihan penginapan, alamat hotel yang ditempah dan tarikh daftar masuk, nombor, laluan dan masa penerbangan yang ditempah, minat, dan setiap ruang teks bebas tepat seperti yang anda taip. Ruang teks bebas ialah catatan, perkara yang mesti dibuat, perkara yang mahu dielakkan, hasil carian yang ditampal dan keperluan pemakanan.' },
            { term: 'Apabila anda menyunting melalui sembang atau meminta pilihan lain', text: 'Mesej anda dan aktiviti perjalanan itu, iaitu sebahagian daripada rancangan yang ditulis oleh model atau disunting oleh anda.' },
            { term: 'Apabila foto disemak', text: 'Nama tempat dan calon gambar tempat tersebut.' },
            { term: 'Apabila anda meminta pilihan SIM dan data', text: 'Negara destinasi, bulan dan tempoh perjalanan serta bilangan pengembara, bersama teks halaman web awam yang ditemui melalui carian web. Jika anda mengisi syarikat telekomunikasi anda, nama syarikat itu, pelan mudah alih dan negara tempat tinggal anda turut dihantar.' },
          ],
        },
        { type: 'subheading', text: 'Apa yang tidak dihantar' },
        { type: 'p', text: 'Nama, alamat e-mel, id akaun, kewarganegaraan pasport dan nombor rujukan tempahan anda tidak termasuk dalam apa yang dihantar oleh Trippy kepada model AI. Jika anda menaip mana-mana satu daripadanya dalam ruang teks bebas, ia dihantar bersama teks itu.' },
        { type: 'subheading', text: 'Maksudnya bagi anda' },
        {
          type: 'list',
          items: [
            'Tulis hanya apa yang diperlukan oleh rancangan. Keperluan pemakanan boleh dinyatakan dalam sepatah dua kata.',
            'Jangan masukkan keadaan kesihatan, agama, nombor kad pengenalan dan nombor pasport, atau nama orang lain.',
            'Trippy tidak dapat menarik balik atau memadam apa yang sudah diterima oleh penyedia AI, walaupun selepas anda memadam perjalanan atau akaun anda.',
            'Jika anda tidak mahu permintaan perjalanan dikendalikan dengan cara ini, jangan hantar permintaan itu. Anda masih boleh membaca perjalanan yang sudah anda ada.',
          ],
        },
      ],
    },
    {
      id: 'other-people',
      heading: 'Data orang lain yang anda berikan kepada kami',
      blocks: [
        { type: 'p', text: 'Dua ciri melibatkan orang selain anda.' },
        {
          type: 'defs',
          rows: [
            { term: 'Teman perjalanan', text: ['Permintaan perjalanan mengandungi bilangan pengembara dan pasport yang digunakan oleh kumpulan itu, dalam bentuk senarai negara. Trippy tidak meminta nama teman perjalanan atau apa-apa lagi tentang mereka.', 'Sebelum anda memasukkan kewarganegaraan teman perjalanan, pastikan mereka bersetuju anda berbuat demikian bagi tujuan menyemak syarat kemasukan.'] },
            { term: 'Kolaborator', text: ['Untuk menjemput seseorang ke sesuatu perjalanan, anda menaip alamat e-melnya. Trippy menyimpannya bersama perjalanan itu dan memaparkannya kepada anda dan kepada orang tersebut. Trippy tidak menghantar e-mel kepadanya. Dia mendapat akses apabila log masuk ke Trippy dengan akaun Google yang menggunakan alamat itu.', 'Jemput hanya orang yang sudah bersetuju untuk dijemput, dan beritahu mereka bahawa Trippy akan menyimpan alamat e-mel mereka bagi tujuan ini. Anda boleh membuang kolaborator pada halaman perjalanan, dan alamat yang disimpan untuk perjalanan itu akan dipadam.'] },
          ],
        },
        { type: 'p', text: 'Jika anda salah seorang daripada mereka dan mahu butiran anda dibuang, tulis kepada wakil perlindungan data kami: {dpoEmail}.' },
      ],
    },
    {
      id: 'consent',
      heading: 'Persetujuan',
      blocks: [
        { type: 'p', text: 'Kami mengumpul, menggunakan dan mendedahkan data peribadi anda hanya dengan persetujuan anda, atau apabila PDPA atau undang-undang lain membenarkan atau menghendakinya tanpa persetujuan.' },
        { type: 'subheading', text: 'Cara anda memberikan persetujuan' },
        {
          type: 'list',
          items: [
            '**Apabila anda membuat akaun:** Dengan menekan Sign in with Google, anda bersetuju dengan pengumpulan identiti akaun anda, serta kiraan penggunaan dan log diagnostik yang direkodkan oleh aplikasi semasa anda menggunakannya, bagi tujuan yang disenaraikan di atas.',
            '**Apabila anda menggunakan sesuatu ciri:** Dasar ini menyenaraikan kegunaan setiap jawapan. Apabila anda mengisi profil, menghantar permintaan perjalanan, menjemput kolaborator, membuat pautan kongsi atau menyediakan pautan kalendar, anda bersetuju maklumat itu digunakan untuk ciri tersebut, termasuk dihantar kepada penyedia yang diperlukan oleh ciri itu. Bagi permintaan perjalanan, suntingan melalui sembang, permintaan pilihan lain atau permintaan pilihan SIM dan data, ini termasuk model Gemini Google pada peringkat percuma, mengikut syarat yang dinyatakan di bawah [Model AI dan peringkat percuma Google](#/privacy/ai-models). Untuk menyambungkan Kalendar iCloud, anda menandakan satu kotak sebagai tanda setuju bahawa Trippy menyimpan kata laluan khusus aplikasi anda.',
            '**Apabila pelayar anda bertanya:** Pemberitahuan dimatikan sehingga anda membenarkannya apabila ditanya oleh pelayar.',
            '**Apabila anda menghidupkan Location (lokasi) dalam pemalam cermin mata:** Location dimatikan sehingga anda menghidupkannya, pada halaman pemalam Trippy dalam aplikasi Even. Jika aplikasi Even belum mempunyai kebenaran lokasi telefon anda, aplikasi itu akan memintanya. Pilihan itu diingati dalam aplikasi Even pada telefon anda.',
            '**Apabila anda menghidupkan Directions (arah) dalam pemalam cermin mata:** Directions dimatikan sehingga anda menghidupkannya, pada halaman yang sama, dan ia memerlukan Location. Menghidupkannya tidak menghantar apa-apa. Kedudukan dihantar hanya apabila anda mengetik Ask pada halaman Route atau halaman Transit cermin mata, atau satu laluan atau Find pada halaman Start, apabila kaki halaman menyatakan Sends position, sekali bagi setiap ketikan, dan tidak sekali-kali di latar belakang.',
          ],
        },
        { type: 'subheading', text: 'Persetujuan yang dianggap telah diberikan' },
        { type: 'p', text: 'Dalam beberapa keadaan, PDPA menganggap anda telah memberikan persetujuan tanpa permintaan yang berasingan (deemed consent). Dua daripadanya terpakai kepada Trippy.' },
        {
          type: 'list',
          items: [
            '**Melalui perbuatan:** Apabila anda memberikan maklumat secara sukarela bagi tujuan yang jelas daripada konteksnya, misalnya menaip keperluan pemakanan supaya rancangan sesuai dengan anda, anda dianggap bersetuju maklumat itu digunakan bagi tujuan tersebut.',
            '**Kerana keperluan kontrak:** Apabila anda meminta Trippy melakukan sesuatu yang hanya dapat dilakukan dengan menyerahkan data anda kepada penyedia, misalnya menyimpan perjalanan di Supabase atau menghantar permintaan perjalanan kepada model AI untuk ditulis, anda dianggap bersetuju dengan pendedahan itu dan dengan penggunaan data tersebut oleh penyedia untuk melaksanakan tugas itu.',
          ],
        },
        { type: 'p', text: 'Kami tidak bergantung pada persetujuan yang dianggap diberikan melalui pemberitahuan. Jika kami mahu menggunakan data anda bagi tujuan baharu, kami akan bertanya kepada anda dahulu.' },
        { type: 'subheading', text: 'Apa yang wajib dan apa yang pilihan' },
        {
          type: 'defs',
          rows: [
            { term: 'Wajib', text: 'Akaun Google, yang membekalkan alamat e-mel, nama dan gambar anda. Untuk sesuatu rancangan, permintaan perjalanan sekurang-kurangnya memerlukan destinasi anda, bila atau berapa lama, dan bilangan orang yang pergi.' },
            { term: 'Pilihan', text: 'Kewarganegaraan pasport dan pasport teman perjalanan, syarikat telekomunikasi dan pelan mudah alih, keperluan pemakanan, catatan, perkara yang mesti dibuat, perkara yang mahu dielakkan, hasil carian yang ditampal, hotel yang sudah ditempah, penerbangan yang sudah ditempah, pilihan penerbangan dan penginapan, kolaborator, pautan kongsi, pautan kalendar, sambungan Kalendar iCloud, pemberitahuan, Location dalam pemalam cermin mata dan Directions dalam pemalam cermin mata. Jika anda tidak mengisinya, rancangan kurang disesuaikan dengan anda atau ada ciri yang tidak anda gunakan. Anda masih boleh menggunakan Trippy.' },
          ],
        },
        { type: 'p', text: 'Kami tidak meminta lebih daripada yang diperlukan oleh sesuatu ciri, dan kami tidak menjadikan persetujuan terhadap perkara lain sebagai syarat untuk menggunakan Trippy.' },
        { type: 'subheading', text: 'Mesej pemasaran' },
        { type: 'p', text: 'Trippy tidak menghantar e-mel, mesej teks atau panggilan pemasaran. Aplikasi ini tidak menghantar apa-apa e-mel langsung. Kami menulis kepada anda hanya untuk menjawab permintaan anda atau tentang perkara yang wajib kami maklumkan, seperti pelanggaran data atau penutupan akaun anda.' },
      ],
    },
    {
      id: 'withdrawal',
      heading: 'Menarik balik persetujuan',
      blocks: [
        { type: 'p', text: 'Anda boleh menarik balik persetujuan anda terhadap pengumpulan, penggunaan atau pendedahan data peribadi anda pada bila-bila masa, bagi satu tujuan atau bagi kesemuanya. Menarik balik persetujuan tidak dikenakan bayaran. Anda menarik balik persetujuan dalam aplikasi, dengan memadam data yang berkenaan atau memadam akaun anda. Tiada sesiapa perlu melakukannya untuk anda.' },
        { type: 'subheading', text: 'Cara menarik balik' },
        {
          type: 'defs',
          rows: [
            { term: 'Dalam aplikasi', text: ['Buang kolaborator, atau tekan Stop sharing (henti berkongsi), pada halaman perjalanan.', 'Matikan pautan kalendar, atau putuskan sambungan Kalendar iCloud, dalam Settings, di bawah Calendar.', 'Matikan Directions (arah) atau Location (lokasi) pada halaman pemalam Trippy dalam aplikasi Even, atau tarik balik kebenaran lokasi daripada aplikasi Even dalam tetapan telefon anda.', 'Padam perjalanan dari papan pemuka atau halaman perjalanan. Padam semua perjalanan anda dalam Settings, di bawah Data.', 'Tetapkan kewarganegaraan pasport anda kepada Not set (tidak ditetapkan), kosongkan syarikat telekomunikasi dan pelan mudah alih anda, atau tukar nama dan bandar tempat tinggal anda, dalam Settings, di bawah You.', 'Kosongkan salinan yang disimpan pada peranti anda dalam Settings, di bawah Data, atau log keluar.', 'Matikan pemberitahuan bagi laman ini dalam tetapan pelayar anda.', 'Padam akaun anda dalam Settings, di bawah Account, dengan Delete my account. Ini menarik balik persetujuan anda terhadap semua perkara sekali gus.'] },
            { term: 'Dengan menulis kepada kami', text: 'Bagi apa-apa yang tidak dapat dilakukan dalam aplikasi, tulis kepada wakil perlindungan data kami: {dpoEmail}. Nyatakan penggunaan data yang mana satu yang anda mahu dihentikan.' },
          ],
        },
        { type: 'subheading', text: 'Tempoh yang diperlukan' },
        { type: 'p', text: 'Kawalan dalam aplikasi berkuat kuasa serta-merta. Permintaan bertulis memerlukan notis yang munasabah supaya kami dapat bertindak. Lazimnya kami akan melaksanakannya dalam masa 10 hari bekerja selepas menerimanya, dan jika kami memerlukan masa yang lebih lama, kami akan memberitahu anda sebabnya dan bila ia akan selesai.' },
        { type: 'subheading', text: 'Apa yang berlaku apabila anda menarik balik persetujuan' },
        { type: 'p', text: 'Apabila kami menerima permintaan bertulis, kami akan memberitahu anda kesan penarikan balik itu supaya anda dapat membuat keputusan dengan maklumat yang lengkap. Ringkasnya, bagi setiap perkara yang persetujuannya boleh ditarik balik:' },
        facts([], [
            ['Penyimpanan identiti akaun anda oleh kami', 'Anda menarik balik persetujuan ini dengan memadam akaun anda. Akaun, profil dan perjalanan milik anda dipadam, dan anda tidak lagi dapat log masuk kepadanya.'],
            ['Penghantaran permintaan perjalanan kepada model AI', 'Trippy tidak dapat menulis rancangan baharu, mencadangkan pilihan lain atau menyunting melalui sembang untuk anda. Anda masih boleh membaca perjalanan sedia ada dan mengimport rancangan yang ditulis di tempat lain.'],
            ['Penyimpanan kewarganegaraan pasport anda oleh kami', 'Kad syarat kemasukan tidak lagi dapat memberitahu anda apa yang diperlukan oleh pasport anda.'],
            ['Penyimpanan bandar tempat tinggal dan mata wang anda oleh kami', 'Rancangan tidak lagi bermula dari bandar tempat tinggal anda, dan harga tidak dipaparkan dalam mata wang anda.'],
            ['Penyimpanan syarikat telekomunikasi dan pelan mudah alih anda oleh kami', 'Pilihan SIM dan data tidak lagi dapat memberitahu kos perayauan pada pelan anda sendiri. Perjalanan yang sudah disemak mengekalkan syarikat telekomunikasi dan pelan yang digunakan semasa semakan itu, sehingga anda menyemaknya semula atau memadam perjalanan itu.'],
            ['Perkongsian perjalanan', 'Pautan itu tidak lagi berfungsi bagi semua orang yang memilikinya, atau kolaborator itu kehilangan akses.'],
            ['Pautan kalendar', 'Pautan itu tidak lagi berfungsi, dan kalendar yang menggunakannya menjadi kosong apabila ia dikemas kini seterusnya.'],
            ['Sambungan Kalendar iCloud', 'Trippy memadam Apple ID dan kata laluan khusus aplikasi anda, dan berhenti menulis ke kalendar iCloud anda. Anda memilih sama ada kalendar Trippy turut dibuang daripada iCloud. Jika ia dikekalkan, acaranya kekal seperti sedia ada. Kata laluan khusus aplikasi itu masih wujud di Apple sehingga anda membuangnya di account.apple.com.'],
            ['Log diagnostik tentang akaun anda', 'Memadam akaun anda turut memadam entri log akaun anda. Aplikasi menulis log selagi anda log masuk, jadi untuk menghentikan log baharu, akaun itu perlu dipadam.'],
        ]),
        { type: 'p', text: 'Sebaik sahaja anda menarik balik persetujuan, kami menghentikan penggunaan yang anda bantah dan memberitahu penyedia yang memproses data itu bagi pihak kami supaya turut berhenti. Kami tidak dapat mengambil semula permintaan perjalanan yang sudah diterima oleh model AI.' },
        { type: 'subheading', text: 'Apa yang tidak berubah selepas penarikan balik' },
        { type: 'p', text: 'Menarik balik persetujuan tidak membatalkan apa yang telah dilakukan dengan data anda sebelum itu. Ia juga tidak menghalang kami daripada menyimpan atau menggunakan data peribadi apabila PDPA atau undang-undang bertulis yang lain menghendaki atau membenarkannya tanpa persetujuan, contohnya untuk menyiasat pelanggaran terma kami, menjawab permintaan yang sah daripada pihak berkuasa, atau menguruskan tuntutan undang-undang.' },
      ],
    },
    {
      id: 'access-and-correction',
      heading: 'Melihat dan membetulkan data anda',
      blocks: [
        { type: 'subheading', text: 'Dalam aplikasi' },
        { type: 'p', text: 'Kebanyakan data tentang anda yang disimpan oleh Trippy boleh dilihat pada skrin. Profil anda ada dalam Settings, di bawah You dan di bawah Money and units, dan anda boleh mengubahnya di situ. Akaun yang sedang anda gunakan ditunjukkan di bawah Account. Setiap perjalanan, bersama rancangan, kolaborator dan pautan kongsinya, ada pada halaman perjalanannya, dan anda boleh menyuntingnya di situ. Pautan kalendar dan sambungan Kalendar iCloud anda ada dalam Settings, di bawah Calendar. Kata laluan khusus aplikasi itu tidak dipaparkan lagi. Perjalanan yang disimpan pada peranti anda disenaraikan dalam Settings, di bawah Data. Aplikasi tidak memaparkan permintaan perjalanan seperti yang disimpan, kiraan penggunaan atau log diagnostik. Minta daripada kami jika anda mahu melihatnya.' },
        { type: 'p', text: 'Nama dan gambar anda datang daripada akaun Google anda. Untuk menukar gambar, tukar di Google. Nama yang dipaparkan oleh Trippy boleh ditukar dalam Settings.' },
        { type: 'subheading', text: 'Melalui permintaan' },
        { type: 'p', text: 'Anda berhak meminta daripada kami data peribadi tentang anda yang kami simpan, dan maklumat tentang cara kami menggunakan atau mendedahkannya dalam tempoh setahun sebelum permintaan anda. Anda juga berhak meminta kami membetulkan kesilapan atau maklumat yang tertinggal. Tulis kepada wakil perlindungan data kami: {dpoEmail}.' },
        {
          type: 'defs',
          rows: [
            { term: 'Berapa cepat kami menjawab', text: 'Secepat yang semunasabahnya boleh. Jika kami tidak dapat memberikan akses, atau membuat pembetulan, dalam masa 30 hari selepas permintaan anda, kami akan memberitahu anda dalam tempoh 30 hari itu bila kami dapat melakukannya.' },
            { term: 'Kosnya', text: 'Tiada. Kami tidak mengenakan bayaran untuk akses atau pembetulan.' },
            { term: 'Mengesahkan identiti anda', text: 'Kami mungkin meminta anda menulis daripada, atau membuat pengesahan melalui, alamat e-mel akaun anda sebelum kami menyerahkan apa-apa.' },
            { term: 'Apabila kami membuat pembetulan', text: 'Kami membuat pembetulan secepat yang boleh dilaksanakan dan menghantar data yang telah dibetulkan kepada setiap organisasi yang menerima data itu daripada kami dalam tempoh setahun sebelumnya, melainkan organisasi itu tidak lagi memerlukannya.' },
            { term: 'Apabila kami mungkin menolak', text: 'Dalam keadaan tertentu, PDPA membenarkan atau menghendaki kami menolak, contohnya apabila pemberian akses akan mendedahkan data peribadi orang lain atau apabila permintaan itu remeh atau bersifat menyusahkan. Jika kami menolak, kami akan memberitahu anda dan menyimpan salinan data yang berkenaan selama sekurang-kurangnya 30 hari supaya anda boleh meminta keputusan itu disemak semula. Jika kami menolak sesuatu pembetulan, kami akan mencatatkan pada rekod itu pembetulan yang anda minta.' },
          ],
        },
        { type: 'p', text: 'PDPA juga memperuntukkan hak untuk meminta data anda dihantar kepada organisasi lain. Pada tarikh dasar ini, bahagian undang-undang itu belum dikuatkuasakan. Buat sementara ini, anda boleh mengeksport mana-mana perjalanan sebagai PDF dari halaman perjalanannya.' },
      ],
    },
    {
      id: 'accuracy',
      heading: 'Memastikan data anda tepat',
      blocks: [
        { type: 'p', text: 'Kami mengambil langkah yang munasabah untuk memastikan data peribadi tepat dan lengkap apabila kami menggunakannya untuk membuat keputusan yang memberi kesan kepada anda atau menyerahkannya kepada pihak lain. Pada praktiknya, hampir kesemuanya datang terus daripada anda atau daripada akaun Google anda, dan Trippy menggunakannya seperti yang diberikan.' },
        { type: 'p', text: 'Sebab itu peranan anda penting. Kad syarat kemasukan hanya betul bagi pasport yang anda masukkan, dan sesuatu rancangan hanya betul bagi tarikh dan tempat yang anda berikan. Pastikan profil anda terkini, dan betulkan permintaan perjalanan jika rancangan anda berubah.' },
      ],
    },
    {
      id: 'protection',
      heading: 'Cara kami melindungi data anda',
      blocks: [
        { type: 'p', text: 'Kami menggunakan langkah keselamatan yang munasabah untuk mencegah akses, pengumpulan, penggunaan, pendedahan, penyalinan, pengubahan dan pelupusan tanpa kebenaran, serta kehilangan data. Inilah langkah yang sedang digunakan.' },
        {
          type: 'list',
          items: [
            '**Sambungan yang disulitkan:** Laman ini dan setiap permintaan kepada pangkalan data, perkhidmatan log masuk dan fungsi pelayan kami dihantar melalui HTTPS.',
            '**Tiada kata laluan log masuk disimpan oleh Trippy:** Log masuk hanya melalui Google. Google menyemak kata laluan anda dan memberitahu kami siapa anda. Satu-satunya kata laluan yang disimpan oleh Trippy ialah kata laluan khusus aplikasi Apple bagi orang yang menyambungkan Kalendar iCloud. Ia disimpan dalam bentuk tersulit, kuncinya disimpan berasingan daripada pangkalan data, dan ia tidak pernah dihantar semula ke pelayar.',
            '**Peraturan akses dalam pangkalan data:** Setiap jadual mempunyai peraturan pada peringkat baris: sesuatu akaun hanya boleh membaca dan mengubah profil dan perjalanannya sendiri, serta perjalanan yang ia dijemput untuk sertai, mengikut peranan yang diberikan kepadanya.',
            '**Semakan pada pelayan:** Fungsi yang menulis rancangan, menjawab suntingan melalui sembang dan mencari foto hanya menerima permintaan daripada akaun yang sudah log masuk, dan penulis rancangan serta penyunting sembang mempunyai had harian.',
            '**Pautan kongsi yang diringkaskan:** Pautan kongsi memaparkan salinan perjalanan yang dikurangkan isinya. Lihat [Pautan kongsi dan kolaborator](#/privacy/shared-links).',
            '**Kunci tidak disimpan pada peranti anda:** Kunci bagi perkhidmatan AI dan foto disimpan pada pelayan. Pelayar anda tidak pernah menerimanya.',
            '**Pentadbiran yang terhad:** Selain orang yang anda kongsikan perjalanan dengannya, hanya akaun yang diberi peranan pentadbir oleh pengendali boleh membaca profil, perjalanan dan log diagnostik anda. Pengendali juga boleh mencapai pangkalan data melalui konsol penyedia itu sendiri. Kami menggunakan akses itu hanya untuk membaiki kerosakan, menjawab permintaan anda dan menguatkuasakan terma kami.',
          ],
        },
        { type: 'subheading', text: 'Batasan yang perlu anda tahu' },
        {
          type: 'list',
          items: [
            'Sesi log masuk anda, dan salinan perjalanan yang disimpan untuk kegunaan tanpa sambungan, disimpan dalam pelayar anda tanpa disulitkan, seperti yang lazim bagi aplikasi web. Pada peranti yang dikongsi atau dipinjam, log keluar apabila selesai. Log keluar membuang sesi, ringkasan profil dan perjalanan luar talian daripada peranti itu.',
            'Foto perjalanan yang disalin oleh pelayan kami daripada sumber berlesen disimpan dalam storan fail awam. Ia gambar tempat, bukan gambar anda, dan storan itu tidak boleh disemak imbas, tetapi sesiapa yang mempunyai alamat sesuatu foto boleh membukanya.',
            'Pautan kongsi berfungsi bagi sesiapa sahaja yang memilikinya, jadi hantar hanya kepada orang yang anda percayai dengan rancangan itu. Begitu juga pautan kalendar anda, yang berfungsi sehingga anda menetapkannya semula atau mematikannya.',
            'Tiada kaedah penyimpanan atau penghantaran yang selamat sepenuhnya. Kami tidak dapat berjanji bahawa pelanggaran tidak akan berlaku. Bahagian tentang [pelanggaran data](#/privacy/breach) menerangkan tindakan kami jika ia berlaku.',
          ],
        },
      ],
    },
    {
      id: 'retention',
      heading: 'Berapa lama kami menyimpan data anda',
      blocks: [
        { type: 'p', text: 'Kami menyimpan data peribadi hanya selagi tujuan asal pengumpulannya masih memerlukannya, atau selagi ada sebab undang-undang atau perniagaan yang menghendakinya. Selepas itu kami memadamnya atau membuang apa yang mengaitkannya dengan anda. Setiap jenis data di bawah disimpan sehingga berlakunya perkara yang dinyatakan di sebelahnya.' },
        facts([], [
            ['Identiti akaun dan profil', 'Anda memadam akaun anda.'],
            ['Perjalanan, bersama permintaan, rancangan, kolaborator dan pautan kongsinya', 'Anda memadam perjalanan itu atau akaun anda. Memadam perjalanan turut memadam larian penulisan rancangannya, kolaboratornya dan pautan kongsinya.'],
            ['Pautan kongsi', 'Pautan kongsi berhenti berfungsi 7 hari selepas dibuat, kemudian dipadam. Ia tamat lebih awal jika anda menekan Stop sharing atau memadam perjalanan itu. Anda boleh membuat pautan baharu pada bila-bila masa.'],
            ['Pautan kalendar', 'Anda menetapkannya semula, mematikannya atau memadam akaun anda. Penetapan semula menghasilkan pautan baharu, dan pautan lama berhenti berfungsi.'],
            ['Sambungan Kalendar iCloud, bersama Apple ID dan kata laluan khusus aplikasi anda', 'Anda memutuskan sambungan atau memadam akaun anda. Masa percubaan anda untuk menyambung disimpan sedikit lebih lama, bagi mengehadkan kekerapan percubaan, dan dipadam apabila anda memadam akaun anda.'],
            ['Alamat e-mel kolaborator', 'Anda membuang kolaborator itu, atau perjalanan itu dipadam.'],
            ['Mesej suntingan melalui sembang', 'Tidak disimpan oleh Trippy. Mesej itu hilang daripada aplikasi apabila anda menutup halaman.'],
            ['Kiraan penggunaan harian', 'Kira-kira 7 hari selagi anda terus menggunakan ciri itu: kiraan yang lebih lama daripada itu dibuang apabila akaun anda menggunakannya lagi. Kiraan yang tertinggal selepas anda berhenti dibuang apabila anda memadam akaun anda.'],
            ['Kiraan permintaan laluan daripada pemalam cermin mata', 'Satu hari. Kiraan itu mengandungi akaun dan masanya, tidak sekali-kali kedudukan.'],
            ['Log diagnostik', 'Sehingga satu tahun. Entri yang lebih lama daripada satu tahun dipadam secara automatik. Entri akaun anda dipadam lebih awal jika anda memadam akaun anda. Apabila anda memadam satu perjalanan sahaja, entrinya kekal sehingga waktu itu dengan medan perjalanan dikosongkan.'],
            ['Foto perjalanan yang disalin oleh pelayan kami', 'Foto itu mungkin kekal selepas anda memadam satu perjalanan sahaja, difailkan di bawah id perjalanan. Memadam akaun anda membuang foto yang disimpan bagi setiap perjalanan milik anda. Ia foto tempat yang telah diterbitkan dan tidak menyatakan apa-apa tentang anda.'],
            ['Sesi, ringkasan profil dan perjalanan luar talian dalam pelayar anda', 'Anda log keluar, mengosongkannya dalam Settings di bawah Data, atau memadam akaun anda pada peranti itu.'],
            ['Pilihan, tanda semak dan kumpulan bandar dalam pelayar anda', 'Anda mengosongkan data laman dalam pelayar anda, atau memadam akaun anda pada peranti itu. Memadam semua perjalanan anda dalam Settings turut membuang tanda semaknya.'],
            ['Permintaan perjalanan yang sedang diisi', 'Anda menutup tab pelayar.'],
        ]),
        { type: 'subheading', text: 'Memadam perjalanan' },
        { type: 'p', text: 'Padam satu perjalanan dari papan pemuka atau dari halaman perjalanannya. Padam setiap perjalanan milik anda dalam Settings, di bawah Data. Pemadaman berlaku serta-merta dan tidak boleh dibatalkan. Perjalanan yang dikongsi oleh orang lain dengan anda ialah milik mereka dan tidak terjejas.' },
        { type: 'subheading', text: 'Memadam akaun anda' },
        { type: 'p', text: 'Anda memadam akaun anda sendiri, dalam aplikasi. Buka Settings, pergi ke Account dan tekan Delete my account. Anda tidak perlu menulis kepada sesiapa dan tiada sesiapa perlu meluluskannya. Pemadaman bermula serta-merta dan tidak boleh dibatalkan.' },
        {
          type: 'defs',
          rows: [
            { term: 'Apa yang dibuang', text: ['Log masuk anda di Trippy dan profil anda.', 'Setiap perjalanan milik anda, bersama hari, hentian, pautan kongsi dan kolaboratornya.', 'Pautan kalendar anda, dan sambungan Kalendar iCloud anda bersama Apple ID dan kata laluan khusus aplikasi yang disimpan.', 'Kiraan penggunaan anda dan entri log diagnostik akaun anda.', 'Foto yang disimpan bagi perjalanan tersebut.', 'Segala yang disimpan oleh Trippy pada peranti tempat anda melakukannya: sesi log masuk, ringkasan profil, perjalanan luar talian, pilihan dan tanda semak.'] },
            { term: 'Apa yang tidak dapat dibuang', text: ['Salinan dalam sandaran penyedia pengehosan kami. Salinan itu hilang apabila sandaran tersebut luput.', 'Apa yang sudah diterima oleh penyedia AI dan foto semasa rancangan anda ditulis. Mereka menyimpan atau memadamnya mengikut terma mereka sendiri.', 'Salinan yang disimpan oleh anda atau orang lain, seperti PDF.', 'Kalendar Trippy dalam akaun iCloud anda dan kata laluan khusus aplikasi di Apple, jika anda pernah menyambungkan Kalendar iCloud. Putuskan sambungan dahulu dan pilih untuk membuang kalendar itu, atau padamnya dalam aplikasi kalendar anda, dan buang kata laluan itu di account.apple.com.', 'Perjalanan milik orang lain yang dikongsi dengan anda. Perjalanan itu kekal dengan pemiliknya.'] },
          ],
        },
        { type: 'p', text: 'Pada mana-mana peranti lain yang pernah anda gunakan, log keluar atau kosongkan data laman dalam pelayar untuk membuang apa yang disimpan di situ.' },
        { type: 'p', text: 'Jika anda log masuk semula dengan akaun Google yang sama selepas itu, akaun baharu yang kosong akan dibuat. Untuk menghalang Google daripada menawarkan Trippy sebagai aplikasi yang disambungkan, buang Trippy dalam tetapan akaun Google anda.' },
        { type: 'subheading', text: 'Sandaran dan penahanan atas sebab undang-undang' },
        { type: 'p', text: 'Data yang dipadam mungkin kekal dalam sandaran penyedia pangkalan data kami sehingga sandaran itu luput. Kami mungkin menyimpan data tertentu lebih lama apabila undang-undang menghendakinya atau apabila kami memerlukannya untuk sesuatu pertikaian atau siasatan, dan hanya selama perkara itu berlangsung.' },
      ],
    },
    {
      id: 'service-providers',
      heading: 'Siapa yang menerima data anda',
      blocks: [
        { type: 'p', text: 'Kami tidak menjual data peribadi, menyewakannya atau memberikannya kepada pengiklan. Namun Trippy bergantung pada perkhidmatan lain untuk berfungsi, dan setiap satunya menerima hanya apa yang diperlukan oleh tugasnya. Senarai pertama ialah perkhidmatan yang menerima data daripada pelayan kami. Senarai kedua ialah hos yang dihubungi oleh pelayar anda sendiri semasa anda menggunakan Trippy.' },
        facts(['Menerima:'], [
            ['Supabase', 'Mengehos log masuk, pangkalan data, storan fail dan fungsi pelayan. Pangkalan data, log masuk dan foto yang disimpan berada di Singapura, pada Amazon Web Services di rantau Singapuranya.', 'Segala-galanya dalam akaun anda: identiti daripada Google, profil, perjalanan, alamat e-mel kolaborator, pautan kongsi, pautan kalendar, sambungan Kalendar iCloud bersama kata laluannya yang disulitkan, kiraan penggunaan dan log, serta kiraan permintaan laluan yang disimpan selama satu hari'],
            ['Google, untuk log masuk', 'Mengesahkan siapa anda apabila anda menekan Sign in with Google', 'Anda log masuk pada halaman Google sendiri. Google tahu bahawa anda menggunakan Trippy dan menghantar alamat e-mel, nama dan gambar anda kepada perkhidmatan log masuk kami.'],
            ['Google Gemini', 'Model AI utama, digunakan pada peringkat percuma perkhidmatan Google. Ia menulis rancangan, menjawab suntingan melalui sembang, mencadangkan pilihan lain, menyemak calon foto dan membaca halaman web untuk pilihan SIM dan data.', 'Permintaan perjalanan: destinasi, tarikh, hari cuti, bilangan pengembara, belanjawan, bandar berlepas dan negara tempat tinggal, pilihan penginapan, alamat hotel yang ditempah dan tarikh daftar masuk, nombor, laluan dan masa penerbangan yang ditempah, minat, dan teks bebas anda termasuk keperluan pemakanan. Bagi suntingan melalui sembang, mesej anda dan aktiviti perjalanan itu. Bagi foto, nama tempat dan calon gambar. Apabila anda mengimport dokumen, teks dokumen itu dihantar kepada Google Gemini untuk dijadikan pelan, dan fail itu sendiri tidak disimpan. Bagi pilihan SIM dan data, negara destinasi, bulan dan tempoh perjalanan, bilangan pengembara dan teks halaman web awam, dan jika anda mengisi syarikat telekomunikasi anda, nama syarikat itu, pelan mudah alih dan negara tempat tinggal anda.'],
            ['Mistral AI', 'Model AI sandaran, digunakan untuk sesuatu rancangan hanya jika Gemini gagal', 'Permintaan perjalanan yang sama seperti Gemini'],
            ['Serper dan Tavily', 'Carian foto, melalui tempat di Google Maps dan carian imej web, digunakan apabila sumber berlesen tidak menemui apa-apa. Carian web, apabila anda meminta pilihan SIM dan data', 'Nama tempat, bandar dan koordinat peta daripada rancangan. Hotel yang anda namakan dalam permintaan boleh menjadi salah satu tempat itu. Bagi pilihan SIM dan data, negara destinasi dan tahun perjalanan, dan jika anda mengisi syarikat telekomunikasi anda, nama syarikat itu dan pelan mudah alih anda.'],
            ['Wikimedia (Wikipedia, Wikimedia Commons, Wikidata), Openverse, Pexels dan Mapillary', 'Foto berlesen bagi tempat dan lokasi', 'Nama tempat dan lokasi serta koordinat peta'],
            ['Overpass, perkhidmatan carian bagi data OpenStreetMap', 'Mencari lokasi berhampiran sesuatu tempat', 'Nama tempat dan koordinat peta'],
            ['Photon oleh Komoot', 'Carian tempat dan menamakan bandar tempat sesuatu lokasi berada', 'Nama tempat yang anda cari dan koordinat peta lokasi'],
            ['Penghala awam OSRM', 'Arah berjalan kaki apabila anda menyunting aktiviti', 'Dua set koordinat peta'],
            ['Geoapify', 'Laluan berjalan kaki dan memandu untuk pemalam cermin mata, dikira daripada data OpenStreetMap, hanya apabila anda memintanya dengan Directions dihidupkan', 'Dua set koordinat peta: tempat telefon anda berada dan tempat hentian itu berada. Tiada nama, akaun, pautan atau alamat telefon. Untuk mencari tempat sesuatu perjalanan yang dirancang bermula (stesen, perhentian, tempat ambilan): namanya dan jenis pengangkutannya, bersama koordinat hentian sebelumnya dalam rancangan anda, atau koordinat telefon anda apabila rancangan itu tiada tempat sedemikian.'],
            ['Google Routes', 'Arah pengangkutan awam untuk pemalam cermin mata, hanya apabila anda memintanya dengan Directions dihidupkan', 'Dua set koordinat peta: tempat telefon anda berada dan tempat hentian itu berada. Tiada nama, akaun, pautan atau alamat telefon. Google memprosesnya di bawah termanya sendiri.'],
            ['Transitous', 'Arah pengangkutan awam untuk pemalam cermin mata, dikira daripada jadual waktu awam, hanya apabila anda memintanya dengan Directions dihidupkan dan Google tidak memberi laluan', 'Dua set koordinat peta yang sama, bersama nama aplikasi dan alamat hubungan kami. Tiada nama, akaun, pautan atau alamat telefon anda. Transitous menyatakan bahawa ia menyimpan log permintaan, yang mengandungi titik mula dan titik akhir perjalanan yang diminta, sehingga dua hari.'],
            ['Apple, untuk Kalendar iCloud', 'Menyimpan kalendar bernama Trippy dalam akaun iCloud anda sendiri, hanya jika anda menyambungkan Kalendar iCloud', 'Acara perjalanan yang ditulis ke kalendar itu: hari, hentian, penginapan, penerbangan dan perjalanan lain, bersama tempat, masa, catatan dan nombor rujukan tempahannya. Apple ID dan kata laluan khusus aplikasi anda, yang dihantar sebagai log masuk ke Apple setiap kali Trippy menulis.'],
            ['GitHub Pages', 'Mengehos fail laman web Trippy', 'Permintaan halaman anda. Tiada data akaun disimpan di sana.'],
        ]),
        { type: 'subheading', text: 'Apa yang tidak diterima oleh model AI' },
        { type: 'p', text: 'Nama, alamat e-mel, id akaun, kewarganegaraan pasport dan nombor rujukan tempahan anda tidak termasuk dalam apa yang dihantar oleh Trippy kepada Gemini atau Mistral. Teks bebas ialah pengecualiannya: ia dihantar tepat seperti yang anda taip, jadi apa-apa perkara peribadi yang anda tulis di situ turut dihantar.' },
        { type: 'p', text: 'Trippy menggunakan Gemini pada peringkat percuma perkhidmatan Google. Di bawah terma Google bagi peringkat itu, Google boleh menggunakan apa yang dihantar dan jawapan model untuk menambah baik produknya, dan penyemak manusia boleh membacanya. Mistral mengendalikan apa yang diterimanya mengikut termanya sendiri. Bahagian [Model AI dan peringkat percuma Google](#/privacy/ai-models) menerangkan apa yang dihantar dan apa yang tidak patut dimasukkan.' },
        facts(['Melihat:'], [
            ['Google Fonts', 'Muka taip aplikasi', 'Alamat IP dan jenis pelayar anda'],
            ['Pelayan jubin OpenStreetMap', 'Peta pada halaman perjalanan', 'Alamat IP, jenis pelayar dan kawasan peta yang anda lihat'],
            ['ThemeParks.wiki', 'Masa beratur, waktu persembahan dan waktu buka secara langsung pada hentian taman tema dalam perjalanan', 'Alamat IP, jenis pelayar dan taman yang mana hentian itu'],
            ['Photon oleh Komoot, Open-Meteo dan Wikipedia', 'Carian bandar, zon waktu dan foto pengepala apabila anda menaip nama bandar dalam perancang perjalanan', 'Nama bandar yang anda taip dan alamat IP anda.'],
            ['flagcdn.com', 'Imej bendera', 'Alamat IP anda dan bendera yang dipaparkan'],
            ['Pelayan imej Wikimedia', 'Foto destinasi', 'Alamat IP anda dan foto yang dipaparkan'],
            ['Pelayan imej Aviasales', 'Logo syarikat penerbangan pada kad penerbangan', 'Alamat IP anda dan kod syarikat penerbangan'],
            ['Hos foto tempat yang ditemui melalui Google Maps atau web, dan hos imej Google bagi gambar profil anda', 'Foto-foto itu, dimuatkan dari tempat ia diterbitkan', 'Alamat IP anda dan foto yang dimuatkan'],
        ]),
        { type: 'p', text: 'Hos-hos ini mungkin meletakkan kuki mereka sendiri pada domain mereka sendiri. Trippy tidak dapat membacanya.' },
        { type: 'subheading', text: 'Aplikasi kalendar anda' },
        { type: 'p', text: 'Jika anda menyediakan pautan kalendar, aplikasi atau perkhidmatan kalendar yang anda gunakan untuk melanggannya, contohnya Apple Calendar atau Google Calendar, mengambil acara perjalanan anda daripada pautan itu. Ia menerima apa yang dipaparkan dalam kalendar: hari, hentian, penginapan, penerbangan dan perjalanan lain, bersama tempat, masa dan catatannya, dan nombor rujukan tempahan hanya jika anda menghidupkannya. Aplikasi atau perkhidmatan itu mengendalikannya mengikut termanya sendiri. Trippy hanya merekodkan bila pautan itu kali terakhir dibaca.' },
        { type: 'subheading', text: 'Pautan yang anda pilih untuk ikuti' },
        { type: 'p', text: 'Halaman perjalanan menawarkan pautan ke Booking.com, Trip.com, Skyscanner, Google Search, Google Maps dan Rome2Rio. Semuanya pautan biasa ke laman lain: tiada kod rakan niaga, dan Trippy tidak memperoleh apa-apa apabila anda mengikutinya atau membuat tempahan di sana. Tiada apa-apa dihantar sehingga anda menekan salah satu daripadanya. Pautan itu kemudian membawa apa yang diperlukan oleh carian, seperti nama penginapan atau bandar, tarikh anda, bilangan orang dewasa atau koordinat peta. Apa yang anda lakukan di laman tersebut tertakluk kepada dasar privasi mereka, bukan dasar ini.' },
        { type: 'subheading', text: 'Pendedahan lain' },
        { type: 'p', text: 'Kami mungkin mendedahkan data peribadi tanpa persetujuan anda apabila PDPA atau undang-undang lain menghendaki atau membenarkannya, contohnya sebagai jawapan kepada perintah mahkamah atau permintaan yang sah daripada agensi awam di Singapura. Jika Trippy diserahkan kepada pengendali baharu, data anda akan berpindah kepada mereka di bawah dasar ini, dan kami akan memberitahu anda terlebih dahulu supaya anda boleh memadam akaun anda sebelum itu.' },
      ],
    },
    {
      id: 'transfer',
      heading: 'Pemindahan ke luar Singapura',
      blocks: [
        { type: 'p', text: 'Trippy tidak mempunyai pelayan sendiri. Pangkalan data, perkhidmatan log masuk dan foto yang disimpan dihoskan di Singapura, oleh Supabase pada Amazon Web Services di rantau Singapuranya. Akaun, profil dan perjalanan anda disimpan di situ, jadi bahagian ini bukan tentang data tersebut.' },
        { type: 'p', text: 'Bahagian ini tentang perkhidmatan di luar Singapura: model AI (Google, dengan Mistral sebagai sandaran), perkhidmatan carian foto, perkhidmatan laluan bagi pemalam cermin mata (Geoapify, Google dan Transitous), serta hos peta dan fon. Sistem mereka boleh berada di negara lain, termasuk Amerika Syarikat dan negara-negara Kesatuan Eropah.' },
        { type: 'p', text: 'PDPA membenarkan kami menghantar data peribadi ke luar Singapura hanya jika kami mengambil langkah yang sewajarnya untuk memastikan data itu dilindungi di sana pada tahap yang setanding dengan PDPA, melainkan ada pengecualian dalam undang-undang yang terpakai. Bagi penyedia yang menerima permintaan perjalanan anda, iaitu Google dan Mistral, kami bergantung pada terma yang mengikat penyedia itu sendiri, dan pada hakikat bahawa pemindahan itu perlu untuk melaksanakan apa yang anda minta daripada Trippy. Pada peringkat percuma, terma Google membenarkannya menggunakan apa yang dihantar untuk menambah baik produknya, seperti yang dinyatakan dalam bahagian [Model AI dan peringkat percuma Google](#/privacy/ai-models). Kami tidak dapat berjanji bahawa setiap negara yang digunakan oleh sesuatu penyedia mempunyai undang-undang seperti PDPA.' },
        { type: 'p', text: 'Perkhidmatan foto, tempat dan laluan menerima nama tempat dan koordinat peta, tanpa apa-apa yang mengenal pasti akaun anda. Jika anda meminta laluan, tempat mula atau arah pengangkutan awam pada cermin mata dengan Directions dihidupkan, koordinat peta itu termasuk kedudukan telefon anda pada saat itu. Bagi laluan berjalan kaki atau memandu, ia dihantar bersama kedudukan hentian kepada Geoapify, yang menyatakan bahawa perkhidmatannya dihoskan di pusat data di Kesatuan Eropah. Bagi arah pengangkutan awam, ia dihantar kepada Google, dan kepada Transitous, perkhidmatan komuniti, apabila Google tidak memberi laluan. Kami bergantung pada hakikat bahawa pemindahan itu perlu untuk melaksanakan apa yang anda minta daripada Trippy. Bagi pilihan SIM dan data, perkhidmatan carian web menerima negara destinasi serta syarikat telekomunikasi dan pelan mudah alih anda jika anda mengisinya, juga tanpa apa-apa yang mengenal pasti akaun anda.' },
        { type: 'p', text: 'Jika anda menyambungkan Kalendar iCloud, acara perjalanan, Apple ID dan kata laluan khusus aplikasi anda dihantar kepada Apple, yang sistemnya boleh berada di luar Singapura. Kami bergantung pada hakikat bahawa pemindahan itu perlu untuk melaksanakan apa yang anda minta daripada Trippy, dan Apple menyimpan kalendar itu mengikut terma akaun iCloud anda sendiri. Aplikasi kalendar yang membaca pautan kalendar anda mengambil acara itu ke tempat aplikasi atau perkhidmatan tersebut beroperasi.' },
        { type: 'p', text: 'Jika anda bertanya, kami akan memberitahu apa yang kami tahu tentang tempat sesuatu penyedia menyimpan data anda dan terma yang mengikatnya.' },
        { type: 'p', text: 'Fon, jubin peta, bendera dan foto diambil oleh pelayar anda sendiri terus daripada hosnya, yang boleh berada di mana-mana sahaja di dunia. Hos itu melihat alamat IP anda dan mengendalikannya mengikut dasar privasi mereka sendiri.' },
      ],
    },
    {
      id: 'shared-links',
      heading: 'Pautan kongsi dan kolaborator',
      blocks: [
        {
          type: 'defs',
          rows: [
            { term: 'Pautan kongsi', text: ['Sesiapa yang mempunyai pautan itu boleh membaca perjalanan tanpa log masuk. Mereka melihat tajuk, tarikh, bilangan pengembara, mata wang, nama, kawasan dan julat harga setiap penginapan, serta hari-hari bersama aktivitinya.', 'Mereka tidak melihat penerbangan, nombor rujukan tempahan, pautan urus tempahan, alamat penginapan, senarai semak tempahan, permintaan perjalanan anda atau nama anda. Pautan itu berhenti berfungsi 7 hari selepas dibuat, atau lebih awal jika anda menekan Stop sharing. Anda boleh membuat pautan baharu pada bila-bila masa.'] },
            { term: 'Kolaborator', text: ['Orang yang anda jemput melalui e-mel melihat keseluruhan perjalanan apabila log masuk. Ini termasuk penerbangan, penginapan dan apa-apa nombor rujukan tempahan di dalamnya, serta permintaan perjalanan itu sendiri, dengan catatan anda, keperluan pemakanan dan pasport kumpulan itu. Penyunting juga boleh mengubah rancangan. Orang yang dijemput boleh melihat jemputan itu dan peranannya.', 'Anda boleh membuang kolaborator pada bila-bila masa pada halaman perjalanan.'] },
            { term: 'Pautan kalendar', text: 'Ini pautan yang berasingan, disediakan dalam Settings di bawah Calendar, untuk aplikasi kalendar. Sesiapa yang memilikinya boleh membaca acara perjalanan semasa dan akan datang anda tanpa log masuk, termasuk penerbangan dan alamat penginapan. Pautan yang sama membolehkan pemalam Trippy untuk cermin mata Even Realities membaca perjalanan anda, termasuk tajuk, tarikh dan rancangan perjalanan yang tamat dalam 14 hari lepas, dan sama ada anda memilih Celsius atau Fahrenheit; pemalam itu menyimpan satu salinan dalam aplikasi Even pada telefon anda. Jika anda menambah kad Trippy pada Dashboard cermin mata, aplikasi Even turut menyimpan pautan itu dan menghantarnya, bersama zon waktu telefon anda, kepada Trippy kira-kira setiap 5 minit untuk mendapatkan kad, juga semasa pemalam ditutup. Kad itu hanya mengandungi masa, tajuk, nama tempat dan perkara yang belum ditempah, tidak sekali-kali nombor rujukan tempahan. Trippy tidak menyimpan zon waktu itu. Nombor rujukan tempahan tidak disertakan melainkan anda menghidupkannya. Pautan ini tidak luput: ia berfungsi sehingga anda menetapkannya semula atau mematikannya.' },
            { term: 'Perjalanan yang dikongsi dengan anda', text: 'Perjalanan itu milik orang yang berkongsinya. Dialah yang menentukan berapa lama ia wujud dan siapa lagi yang melihatnya.' },
          ],
        },
      ],
    },
    {
      id: 'on-device',
      heading: 'Kuki dan storan pada peranti anda',
      blocks: [
        { type: 'p', text: 'Trippy tidak meletakkan kuki. Sebaliknya ia menggunakan storan pelayar anda sendiri, yang kekal pada peranti anda dan tidak dihantar bersama setiap permintaan seperti kuki. Tiada satu pun yang digunakan untuk pengiklanan atau untuk mengekori anda di laman lain.' },
        facts(['Dibuang apabila:'], [
            ['Sesi log masuk', 'Mengekalkan log masuk anda antara lawatan', 'Anda log keluar'],
            ['Pilihan', 'Mengingati paparan, tema, gerakan, bahasa dan unit', 'Anda mengosongkan data laman dalam pelayar anda'],
            ['Ringkasan profil', 'Membolehkan aplikasi dibuka dengan nama, bandar tempat tinggal, mata wang dan kewarganegaraan pasport anda sebelum pelayan menjawab', 'Anda log keluar'],
            ['Perjalanan luar talian: sehingga 5 perjalanan terbaru, senarai perjalanan dan kad taklimat', 'Membolehkan anda membaca rancangan tanpa sambungan', 'Anda log keluar, atau mengosongkannya dalam Settings di bawah Data'],
            ['Tanda semak dan kumpulan bandar', 'Mengingati apa yang anda tandakan pada setiap perjalanan', 'Anda memadam semua perjalanan anda dalam Settings, atau mengosongkan data laman'],
            ['Penanda Kalendar iCloud', 'Mengingati bahawa akaun ini mempunyai sambungan Kalendar iCloud, supaya aplikasi boleh meminta kalendar itu dikemas kini', 'Anda memutuskan sambungan atau log keluar'],
            ['Draf import', 'Menyimpan rancangan yang anda tampal sehingga anda selesai mengimportnya', 'Ia luput, atau anda log keluar'],
            ['Permintaan perjalanan yang sedang diisi', 'Menyimpan jawapan perancang semasa anda beralih antara langkah', 'Anda menutup tab'],
            ['Fail aplikasi', 'Service worker menyimpan salinan aplikasi supaya ia boleh dibuka tanpa sambungan', 'Anda mengosongkan data laman, atau membuang aplikasi yang dipasang'],
        ]),
        { type: 'p', text: 'Memadam akaun anda dalam Settings turut mengosongkan apa yang disimpan oleh Trippy pada peranti tempat anda melakukannya.' },
        { type: 'p', text: 'Oleh sebab aplikasi memerlukan storan ini untuk berjalan, tiada sepanduk persetujuan untuknya. Anda boleh mengosongkannya pada bila-bila masa dalam tetapan pelayar anda. Trippy kemudian akan meminta anda log masuk semula.' },
      ],
    },
    {
      id: 'booking-links',
      heading: 'Pautan tempahan',
      blocks: [
        { type: 'p', text: 'Kad penginapan dan kad penerbangan mempunyai pautan ke laman tempahan dan carian. Semuanya pautan biasa ke laman lain. Tiada kod rakan niaga, tiada sesiapa membayar Trippy untuknya, dan Trippy tidak memperoleh komisen apabila anda membuat tempahan. Trippy sendiri tidak menjual apa-apa dan tidak menempah apa-apa.' },
        { type: 'p', text: 'Pautan hanya membawa apa yang diperlukan oleh carian, seperti nama penginapan atau bandar, tarikh anda dan bilangan orang dewasa. Pautan itu tidak membawa nama, alamat e-mel atau id akaun anda.' },
        { type: 'p', text: 'Apabila anda membuka pautan tempahan, Trippy merekodkan dalam log diagnostiknya bahawa pautan ke laman tempahan itu telah dibuka dari perjalanan tersebut.' },
      ],
    },
    {
      id: 'children',
      heading: 'Kanak-kanak dan remaja',
      blocks: [
        { type: 'p', text: 'Trippy dibuat untuk orang dewasa yang merancang perjalanan mereka sendiri. Ia tidak ditujukan kepada kanak-kanak, dan memerlukan akaun Google, yang ditawarkan oleh Google hanya bermula pada umur minimum tertentu.' },
        { type: 'p', text: 'Jika anda berumur bawah 18 tahun, gunakan Trippy hanya dengan persetujuan ibu bapa atau penjaga yang sudah membaca dasar ini. Di Singapura, Suruhanjaya Perlindungan Data Peribadi (Personal Data Protection Commission) berpandangan bahawa remaja berumur 13 tahun ke atas lazimnya boleh memberikan persetujuan sendiri jika mereka faham apa yang mereka persetujui, dan bagi kanak-kanak bawah 13 tahun, ibu bapa atau penjagalah yang patut memberikannya. Kami tidak mengumpul data peribadi daripada kanak-kanak bawah 13 tahun dengan sengaja.' },
        { type: 'p', text: 'Jika anda percaya seorang kanak-kanak telah memberi kami data peribadi tanpa persetujuan itu, tulis kepada wakil perlindungan data kami dan kami akan memadamnya: {dpoEmail}.' },
      ],
    },
    {
      id: 'breach',
      heading: 'Jika berlaku pelanggaran data',
      blocks: [
        { type: 'p', text: 'Jika kami mempunyai sebab untuk mempercayai bahawa data peribadi dalam jagaan kami telah diakses, didedahkan, disalin, diubah, hilang atau dipadam tanpa kebenaran, kami akan menilai sama ada pelanggaran itu wajib dilaporkan di bawah PDPA. Kami akan melakukannya dengan segera, dan walau apa pun dalam masa 30 hari selepas mengetahuinya. Jika salah satu penyedia kami memaklumkan pelanggaran di pihaknya, langkah yang sama terpakai dari saat kami mengetahuinya.' },
        { type: 'p', text: 'Sesuatu pelanggaran wajib dimaklumkan apabila ia menyebabkan, atau mungkin menyebabkan, kemudaratan yang ketara kepada orang yang terjejas, atau apabila ia menjejaskan 500 orang atau lebih. Dalam keadaan itu kami akan memaklumkan Suruhanjaya Perlindungan Data Peribadi secepat yang boleh dilaksanakan, dan tidak lewat daripada 3 hari kalendar selepas kami membuat penilaian itu. Jika kemudaratan yang ketara mungkin berlaku, kami juga akan memaklumkan setiap orang yang terjejas secepat yang boleh dilaksanakan, di alamat e-mel akaun mereka, tentang apa yang berlaku, data yang terlibat dan apa yang boleh mereka lakukan. Undang-undang tidak menghendaki kami memaklumkan orang yang terjejas jika tindakan yang diambil selepas pelanggaran itu, atau perlindungan yang sudah ada pada data seperti penyulitan, menjadikan kemudaratan yang ketara tidak mungkin berlaku, atau jika Suruhanjaya atau agensi penguatkuasaan undang-undang mengarahkan kami supaya tidak berbuat demikian.' },
      ],
    },
    {
      id: 'changes',
      heading: 'Perubahan pada dasar ini',
      blocks: [
        { type: 'p', text: 'Kami akan mengemas kini dasar ini apabila Trippy mengubah apa yang dikumpulnya, cara ia menggunakannya atau siapa yang menerimanya, dan apabila undang-undang berubah. Tarikh di bawah tajuk ialah tarikh versi terkini.' },
        { type: 'p', text: 'Bagi perubahan yang penting, seperti tujuan baharu, jenis data baharu atau penyedia baharu yang menerima data peribadi, kami akan memaparkan notis dalam aplikasi atau pada halaman ini sebelum perubahan itu berkuat kuasa. Jika perubahan itu memerlukan persetujuan anda, kami akan memintanya. Kami tidak akan menganggap penggunaan Trippy yang berterusan sebagai persetujuan terhadap tujuan baharu.' },
        { type: 'p', text: 'Dasar ini ditulis dalam bahasa Inggeris dan mungkin disediakan dalam bahasa lain untuk kemudahan anda. Jika terjemahan berbeza daripada teks bahasa Inggeris, teks bahasa Inggeris yang terpakai.' },
      ],
    },
    {
      id: 'complaints',
      heading: 'Soalan dan aduan',
      blocks: [
        { type: 'p', text: 'Jika anda ada soalan tentang dasar ini, atau berpendapat kami telah tersilap mengendalikan data peribadi anda, beritahu kami dahulu supaya kami dapat membetulkannya. Tulis kepada wakil perlindungan data kami: {dpoEmail}.' },
        { type: 'p', text: 'Kami akan mengesahkan penerimaan aduan, menyiasatnya dan memberi anda jawapan, lazimnya dalam masa 30 hari.' },
        { type: 'p', text: `Jika anda tidak berpuas hati dengan jawapan kami, anda boleh membuat aduan kepada Suruhanjaya Perlindungan Data Peribadi Singapura, iaitu pengawal selia yang menguatkuasakan PDPA. Laman webnya ialah [pdpc.gov.sg](${PDPC}).` },
        { type: 'p', text: '[Terma penggunaan](#/terms) kami menyatakan peraturan lain bagi penggunaan Trippy.' },
      ],
    },
  ],
};
