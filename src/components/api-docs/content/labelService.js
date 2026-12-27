// API docs for accounts that only buy shipping labels. Guides that do not depend on production
// (signature checks, errors, delivery…) are taken from the main content.
const CREATE_BODY =
  '{"reference":"ERP-1001","ship_to":{"name":"Jane Doe","street1":"1 Market St","city":"San Francisco","state":"CA","postal_code":"94105","country":"US"},"weight":{"value":12,"unit":"oz"},"dimensions":{"length":10,"width":8,"height":4,"unit":"in"}}';

const curl = (method, path, { body, idempotent } = {}) => ({
  code: [
    `curl -X ${method} {{baseUrl}}${path}`,
    '  -H "Authorization: Bearer $EASYJET_API_KEY"',
    idempotent ? '  -H "Idempotency-Key: $(uuidgen)"' : null,
    body ? '  -H "Content-Type: application/json"' : null,
    body ? `  -d '${body}'` : null,
  ]
    .filter(Boolean)
    .join(" \\\n"),
  lang: "bash",
});

const STORE_ORDER_BODY = '{"weight":{"value":12,"unit":"oz"},"dimensions":{"length":10,"width":8,"height":4,"unit":"in"}}';

const EVENT_EXAMPLE = {
  code: '{\n  "id": "9b1c…",\n  "type": "label_shipment.status_changed",\n  "created_at": "2026-12-26T12:00:00.000Z",\n  "environment": "live",\n  "data": {\n    "label_shipment_id": "…",\n    "previous_status": "purchasing",\n    "status": "label_ready",\n    "label_shipment": { "id": "…", "number": "LS-1024", "status": "label_ready", "tracking_number": "…", "label_url": "…" }\n  }\n}',
  lang: "json",
};

const en = {
  subtitle: "Create shipments, compare carrier prices and buy shipping labels from your own system.",
  overview: [
    {
      p: "The EasyJet API lets you buy shipping labels from your own system. Every request is made with an API key of your EasyJet account; prices and rules are the same as in the EasyJet panel, and shipments created through the API are also visible there.",
    },
    { h: "The flow" },
    {
      steps: [
        "Create a shipment with the recipient and the package (status `draft`).",
        "Get the carrier prices and the weight terms.",
        "Buy the label with the `rate_id` you chose. Your wallet is charged.",
        "Print the label from `label_url` and follow the `tracking_number`.",
        "Mark the shipment as shipped, or void a label you will not use.",
      ],
    },
  ],
  quickstart: [
    { p: "1. Create a **test** key in Settings → API Keys. Test keys never buy a real label or charge money." },
    { p: "2. Create a shipment:" },
    curl("POST", "/label-shipments", { body: CREATE_BODY, idempotent: true }),
    { p: "3. Get prices with the `id` of the response:" },
    curl("POST", "/label-shipments/{id}/rates"),
    { p: "4. Buy the label with a `rate_id` and the `terms.version` you accepted:" },
    curl("POST", "/label-shipments/{id}/purchase", {
      body: '{"rate_id":"…","terms_accepted":true,"terms_version":"…"}',
      idempotent: true,
    }),
    { p: "The Postman collection runs this whole flow request by request." },
  ],
  keys: {
    head: ["Key", "Environment"],
    rows: [
      ["`ej_test_…`", "Sandbox: same rules and responses, no real label and no real charge."],
      ["`ej_live_…`", "Live: real labels and wallet charges. Available after EasyJet approves live access."],
    ],
  },
  scopes: {
    head: ["Scope", "Allows"],
    rows: [
      ["`shipping:read`", "Read store orders and label shipments, get prices"],
      ["`shipping:write`", "Create shipments (also from store orders), update and delete them, mark them as shipped"],
      ["`shipping:purchase`", "Buy and void labels (charges the wallet)"],
      ["`wallet:read`", "Balance and transactions"],
      ["`webhooks:manage`", "Webhook endpoints"],
    ],
  },
  sandbox: [
    { p: "Test keys use the same endpoints, validation and statuses as live keys, but their data is kept apart from real shipments." },
    {
      list: [
        "Prices are test prices calculated from the package and no carrier is asked. A ship-to postal code `00000` has no prices.",
        "The label address is not a real file and tracking numbers start with `SANDBOX`.",
        "A sandbox wallet starts at 1000.00 USD; purchases and voids move it like the real wallet.",
        "Voids are confirmed at once. With a live key the carrier can take weeks.",
        "`GET /store-orders` returns sample orders, one per situation: ready, missing weight and size, incomplete address, outside the US, cancelled. No store is asked.",
        "The address of sample order `TEST-1006` changes at the first purchase, so you can try `LABEL_ORDER_ADDRESS_CHANGED`.",
        "Shipments expire 30 days after their last change; up to 500 per account. `POST /sandbox/reset` deletes them.",
      ],
    },
  ],
  envelope: "Requests and responses are JSON. Every response has the same envelope:",
  limits: ["Buying labels", "10", "40"],
  idempotency: "Required for `POST /label-shipments/{id}/purchase`.",
  shipments: {
    title: "Label shipments",
    blocks: [
      { p: "Only US addresses are supported. The sender address on the label is set by EasyJet." },
      { h: "Prices and terms" },
      {
        p: "`POST /label-shipments/{id}/rates` returns the prices and `terms`. The label price is based on the weight and dimensions you send. If the carrier measures something else, the difference is charged to your wallet, sometimes days or weeks later. Show `terms.text` to whoever buys the label and send the `terms.version` they accepted with the purchase. If the terms changed in between you get `409 LABEL_TERMS_OUTDATED`.",
      },
      { p: "Each `rate_id` is valid for 15 minutes and only until the shipment is changed." },
      { h: "Statuses" },
      {
        table: {
          head: ["Status", "Meaning"],
          rows: [
            ["`draft`", "No label yet. Can be changed or deleted."],
            ["`purchasing`", "The carrier has not answered yet. EasyJet keeps checking; do not buy again."],
            ["`label_ready`", "The label can be printed. Can be voided."],
            ["`shipped`", "Marked by you as handed to the carrier. Can be taken back until a store was told."],
            ["`void_pending`", "Waiting for the carrier to confirm the void."],
            ["`voided`", "Cancelled and refunded."],
            ["`review`", "EasyJet is checking the result with the carrier."],
          ],
        },
      },
      {
        note: "Never create a second shipment because a purchase is unclear. If the connection drops, repeat the request with the same `Idempotency-Key`. If the answer is `purchasing` or `review`, wait for the webhook or read the shipment.",
      },
      { h: "Weight differences" },
      {
        p: "Differences are listed in `adjustments` of `GET /label-shipments/{id}` and in `GET /wallet/transactions?label_shipment_id=…`.",
      },
    ],
  },
  storeOrders: {
    title: "Store orders",
    blocks: [
      {
        p: "If a store is linked to your account in the EasyJet panel, its orders are available here and you do not have to send addresses yourself. Stores can only be linked in the panel.",
      },
      {
        steps: [
          "List the orders that wait for a label: `GET /store-orders?status=ready,missing_info`.",
          "Create the shipment of an order. Send only what is missing or different.",
          "Get the prices and buy the label like any other shipment.",
        ],
      },
      curl("POST", "/store-orders/{id}/label-shipment", { body: STORE_ORDER_BODY, idempotent: true }),
      {
        p: "`issues` names what the store did not send. EasyJet never guesses a weight: a wrong weight is charged to your wallet later. If something is still missing you get `400 VALIDATION_ERROR` with the fields.",
      },
      {
        note: "One order gets one label. If the order already has a draft, you get that draft back; if it has a label, `409 LABEL_ORDER_HAS_LABEL`. Void the label to buy a new one.",
      },
      { h: "When the store changes something" },
      { p: "EasyJet reads the order from the store again right before a purchase. In all these cases nothing is charged." },
      {
        table: {
          head: ["Code", "What to do"],
          rows: [
            ["`LABEL_ORDER_ADDRESS_CHANGED`", "The shipment now has the new address. Check it, get rates again and buy. Prices can answer this too: repeat the request. If the new address is incomplete, the old one stays: correct it with `PATCH /label-shipments/{id}`."],
            ["`LABEL_ORDER_CLOSED`", "The order is on hold or shipped in the store, or cancelled in the store or in the panel. Do not retry."],
            ["`LABEL_ORDER_INTERNATIONAL`", "The order goes outside the US. No label can be bought."],
            ["`LABEL_STORE_UNREACHABLE`", "Temporary. Repeat the request with the same `Idempotency-Key`."],
            ["`LABEL_STORE_DISCONNECTED`", "The store connection has to be fixed in the panel."],
          ],
        },
      },
      {
        p: "If the order changes after the label was bought, the label stays as it is and `warnings` shows `address_changed` or `cancelled_in_store`.",
      },
      { h: "Tracking number in the store" },
      {
        p: "Mark the shipment as shipped with `POST /label-shipments/{id}/ship`. About 5 minutes later EasyJet sends the tracking number to the store, and the store tells the buyer. Until then `{ \"shipped\": false }` takes it back; afterwards you get `409 LABEL_STORE_UPDATED`. `store_update` of the shipment shows how it went:",
      },
      {
        table: {
          head: ["`store_update.status`", "Meaning"],
          rows: [
            ["`pending`", "Waiting, or trying again because the store could not be reached."],
            ["`sent`", "The store has the tracking number. If you void this label, undo the shipment in the store too. Until then the order is `shipped_elsewhere` and cannot get another label."],
            ["`not_needed`", "The order was already closed in the store, so no tracking number was sent."],
            ["`failed`", "`error_code` says why. Send `POST /label-shipments/{id}/ship` again with a new `Idempotency-Key`, or close the order in the store yourself."],
          ],
        },
      },
      {
        p: "There is no webhook for `store_update`: read the shipment. A failed update also appears in the `warnings` of the order as `store_update_failed`. Test keys get `sent` at once and no store is told.",
      },
    ],
  },
  webhooks: {
    table: {
      head: ["Event", "When"],
      rows: [
        ["`label_shipment.status_changed`", "The status changed (data: `previous_status`, `status`, `label_shipment`), for example a label is ready or a void was confirmed."],
        ["`webhook.test`", "Sent by `POST /webhooks/{id}/test`."],
      ],
    },
    payloadTitle: "Payload",
    payload:
      "Every event is a JSON POST. `data.label_shipment` is the shipment as it is when the event is sent, in the same shape as `GET /label-shipments/{id}`. The event `id` stays the same across retries: use it to ignore duplicates.",
  },
  postman:
    "Download the collection, import it into Postman, set the `apiKey` collection variable to a test key and run the folders in order. Ids found in responses (store order, shipment, rate, terms) are stored automatically, and POST requests get an `Idempotency-Key`.",
  reset: { summary: "Reset sandbox data", description: "Deletes all sandbox data of your account. Test keys only." },
};

const tr = {
  subtitle: "Kendi sisteminizden gönderi oluşturun, kargo fiyatlarını karşılaştırın ve etiket satın alın.",
  overview: [
    {
      p: "EasyJet API ile kargo etiketlerini kendi sisteminizden satın alırsınız. Her istek EasyJet hesabınıza ait bir API anahtarıyla yapılır; fiyatlar ve kurallar EasyJet panelindekiyle aynıdır ve API ile oluşturulan gönderiler panelde de görünür.",
    },
    { h: "Akış" },
    {
      steps: [
        "Alıcı ve paket bilgisiyle bir gönderi oluşturun (durum `draft`).",
        "Kargo fiyatlarını ve ağırlık koşullarını alın.",
        "Seçtiğiniz `rate_id` ile etiketi satın alın. Tutar bakiyenizden düşer.",
        "Etiketi `label_url` adresinden yazdırın, `tracking_number` ile takip edin.",
        "Gönderiyi gönderildi olarak işaretleyin veya kullanmayacağınız etiketi iptal edin.",
      ],
    },
  ],
  quickstart: [
    { p: "1. Ayarlar → API Anahtarları'ndan bir **test** anahtarı oluşturun. Test anahtarları gerçek etiket almaz ve para çekmez." },
    { p: "2. Bir gönderi oluşturun:" },
    curl("POST", "/label-shipments", { body: CREATE_BODY, idempotent: true }),
    { p: "3. Yanıttaki `id` ile fiyatları alın:" },
    curl("POST", "/label-shipments/{id}/rates"),
    { p: "4. Bir `rate_id` ve kabul ettiğiniz `terms.version` ile etiketi satın alın:" },
    curl("POST", "/label-shipments/{id}/purchase", {
      body: '{"rate_id":"…","terms_accepted":true,"terms_version":"…"}',
      idempotent: true,
    }),
    { p: "Postman koleksiyonu bu akışın tamamını istek istek çalıştırır." },
  ],
  keys: {
    head: ["Anahtar", "Ortam"],
    rows: [
      ["`ej_test_…`", "Sandbox: aynı kurallar ve yanıtlar; gerçek etiket ve gerçek tahsilat yok."],
      ["`ej_live_…`", "Canlı: gerçek etiketler ve bakiye tahsilatı. EasyJet canlı erişimi onayladıktan sonra açılır."],
    ],
  },
  scopes: {
    head: ["Yetki", "İzin verir"],
    rows: [
      ["`shipping:read`", "Mağaza siparişlerini ve gönderileri okuma, fiyat alma"],
      ["`shipping:write`", "Gönderi oluşturma (mağaza siparişinden de), düzeltme, silme ve gönderildi işaretleme"],
      ["`shipping:purchase`", "Etiket satın alma ve iptal (bakiyeden düşer)"],
      ["`wallet:read`", "Bakiye ve hareketler"],
      ["`webhooks:manage`", "Webhook adresleri"],
    ],
  },
  sandbox: [
    { p: "Test anahtarları canlı anahtarlarla aynı endpoint'leri, doğrulamaları ve durumları kullanır; verileri gerçek gönderilerden ayrı tutulur." },
    {
      list: [
        "Fiyatlar paketten hesaplanan test fiyatlarıdır, kargo firmasına sorulmaz. Teslimat posta kodu `00000` ise fiyat dönmez.",
        "Etiket adresi gerçek bir dosya değildir; takip numaraları `SANDBOX` ile başlar.",
        "Sandbox bakiyesi 1000.00 USD ile başlar; satın alma ve iptaller gerçek bakiye gibi işler.",
        "İptaller hemen onaylanır. Canlı anahtarda kargo firmasının onayı haftalar sürebilir.",
        "`GET /store-orders` her durum için bir örnek sipariş döner: hazır, ağırlığı ve ölçüsü eksik, adresi eksik, ABD dışı, iptal edilmiş. Mağazaya sorulmaz.",
        "`TEST-1006` örnek siparişinin adresi ilk satın almada değişir; `LABEL_ORDER_ADDRESS_CHANGED` durumunu bununla deneyebilirsiniz.",
        "Gönderiler son değişiklikten 30 gün sonra silinir; hesap başına en fazla 500. `POST /sandbox/reset` hepsini siler.",
      ],
    },
  ],
  envelope: "İstek ve yanıtlar JSON'dur. Her yanıt aynı yapıdadır:",
  limits: ["Etiket satın alma", "10", "40"],
  idempotency: "`POST /label-shipments/{id}/purchase` için zorunludur.",
  shipments: {
    title: "Etiket gönderileri",
    blocks: [
      { p: "Yalnızca ABD adresleri desteklenir. Etiketteki gönderici adresini EasyJet belirler." },
      { h: "Fiyatlar ve koşullar" },
      {
        p: "`POST /label-shipments/{id}/rates` fiyatları ve `terms` alanını döner. Etiket ücreti gönderdiğiniz ağırlık ve ölçülere göre hesaplanır. Kargo firması farklı ölçerse fark bakiyenizden düşer; bu günler veya haftalar sonra olabilir. `terms.text` metnini etiketi alan kişiye gösterin ve kabul ettiği `terms.version` değerini satın almada gönderin. Koşullar bu arada değiştiyse `409 LABEL_TERMS_OUTDATED` döner.",
      },
      { p: "Her `rate_id` 15 dakika ve yalnızca gönderi değişene kadar geçerlidir." },
      { h: "Durumlar" },
      {
        table: {
          head: ["Durum", "Anlamı"],
          rows: [
            ["`draft`", "Henüz etiket yok. Düzeltilebilir veya silinebilir."],
            ["`purchasing`", "Kargo firması henüz yanıt vermedi. EasyJet kontrol etmeyi sürdürür; tekrar satın almayın."],
            ["`label_ready`", "Etiket yazdırılabilir. İptal edilebilir."],
            ["`shipped`", "Sizin kargoya verildi olarak işaretlediğiniz gönderi. Mağazaya bildirilene kadar geri alınabilir."],
            ["`void_pending`", "Kargo firmasının iptali onaylaması bekleniyor."],
            ["`voided`", "İptal edildi ve parası iade edildi."],
            ["`review`", "EasyJet sonucu kargo firmasıyla kontrol ediyor."],
          ],
        },
      },
      {
        note: "Satın almanın sonucu belirsiz diye ikinci bir gönderi oluşturmayın. Bağlantı koparsa isteği aynı `Idempotency-Key` ile tekrarlayın. Yanıt `purchasing` veya `review` ise webhook'u bekleyin ya da gönderiyi okuyun.",
      },
      { h: "Ağırlık farkları" },
      {
        p: "Farklar `GET /label-shipments/{id}` yanıtındaki `adjustments` alanında ve `GET /wallet/transactions?label_shipment_id=…` içinde görünür.",
      },
    ],
  },
  storeOrders: {
    title: "Mağaza siparişleri",
    blocks: [
      {
        p: "EasyJet panelinde hesabınıza bir mağaza bağlıysa siparişleri buradan alırsınız, adresleri kendiniz göndermezsiniz. Mağaza yalnızca panelden bağlanır.",
      },
      {
        steps: [
          "Etiket bekleyen siparişleri listeleyin: `GET /store-orders?status=ready,missing_info`.",
          "Siparişin gönderisini oluşturun. Yalnızca eksik veya farklı olanı gönderin.",
          "Fiyatları alın ve etiketi diğer gönderilerdeki gibi satın alın.",
        ],
      },
      curl("POST", "/store-orders/{id}/label-shipment", { body: STORE_ORDER_BODY, idempotent: true }),
      {
        p: "`issues`, mağazanın göndermediği bilgileri gösterir. EasyJet ağırlığı tahmin etmez: yanlış ağırlığın farkı sonradan bakiyenizden düşer. Hâlâ eksik varsa alan adlarıyla birlikte `400 VALIDATION_ERROR` döner.",
      },
      {
        note: "Bir siparişe tek etiket alınır. Siparişin taslağı varsa o taslak döner; etiketi varsa `409 LABEL_ORDER_HAS_LABEL`. Yeni etiket için eskisini iptal edin.",
      },
      { h: "Mağazada bir şey değişirse" },
      { p: "EasyJet satın almadan hemen önce siparişi mağazadan yeniden okur. Aşağıdaki durumların hiçbirinde para çekilmez." },
      {
        table: {
          head: ["Kod", "Ne yapmalı"],
          rows: [
            ["`LABEL_ORDER_ADDRESS_CHANGED`", "Gönderi artık yeni adresi taşır. Kontrol edin, fiyatları yeniden alın ve satın alın. Fiyat isteği de bunu dönebilir: isteği tekrarlayın. Yeni adres eksikse eskisi kalır; `PATCH /label-shipments/{id}` ile düzeltin."],
            ["`LABEL_ORDER_CLOSED`", "Sipariş mağazada beklemede veya gönderilmiş, ya da mağazada veya panelde iptal edilmiş. Tekrar denemeyin."],
            ["`LABEL_ORDER_INTERNATIONAL`", "Sipariş ABD dışına gidiyor. Etiket alınamaz."],
            ["`LABEL_STORE_UNREACHABLE`", "Geçici. İsteği aynı `Idempotency-Key` ile tekrarlayın."],
            ["`LABEL_STORE_DISCONNECTED`", "Mağaza bağlantısının panelden düzeltilmesi gerekir."],
          ],
        },
      },
      {
        p: "Sipariş, etiket alındıktan sonra değişirse etiket olduğu gibi kalır; `warnings` alanında `address_changed` veya `cancelled_in_store` görünür.",
      },
      { h: "Takip numarasının mağazaya yazılması" },
      {
        p: "Gönderiyi `POST /label-shipments/{id}/ship` ile gönderildi olarak işaretleyin. EasyJet yaklaşık 5 dakika sonra takip numarasını mağazaya yazar, mağaza da alıcıya haber verir. O zamana kadar `{ \"shipped\": false }` ile geri alabilirsiniz; sonrasında `409 LABEL_STORE_UPDATED` döner. Sonuç, gönderinin `store_update` alanındadır:",
      },
      {
        table: {
          head: ["`store_update.status`", "Anlamı"],
          rows: [
            ["`pending`", "Bekliyor veya mağazaya ulaşılamadığı için yeniden deneniyor."],
            ["`sent`", "Takip numarası mağazada. Bu etiketi iptal ederseniz gönderimi mağazada da geri alın. O zamana kadar sipariş `shipped_elsewhere` durumunda kalır ve yeni etiket alamaz."],
            ["`not_needed`", "Sipariş mağazada zaten kapalıydı, takip numarası yazılmadı."],
            ["`failed`", "Nedeni `error_code` alanında. `POST /label-shipments/{id}/ship` isteğini yeni bir `Idempotency-Key` ile tekrarlayın ya da siparişi mağazada kendiniz kapatın."],
          ],
        },
      },
      {
        p: "`store_update` için webhook yoktur: gönderiyi okuyun. Yazılamayan takip numarası, siparişin `warnings` alanında da `store_update_failed` olarak görünür. Test anahtarlarında durum hemen `sent` olur ve hiçbir mağazaya istek gitmez.",
      },
    ],
  },
  webhooks: {
    table: {
      head: ["Olay", "Ne zaman"],
      rows: [
        ["`label_shipment.status_changed`", "Durum değişti (data: `previous_status`, `status`, `label_shipment`); örneğin etiket hazır oldu veya iptal onaylandı."],
        ["`webhook.test`", "`POST /webhooks/{id}/test` ile gönderilir."],
      ],
    },
    payloadTitle: "Gövde",
    payload:
      "Her olay bir JSON POST'tur. `data.label_shipment`, olay gönderildiği andaki gönderiyi `GET /label-shipments/{id}` ile aynı yapıda içerir. Olayın `id` değeri tekrar denemelerde değişmez: tekrarları ayıklamak için kullanın.",
  },
  postman:
    "Koleksiyonu indirip Postman'e aktarın, `apiKey` koleksiyon değişkenine bir test anahtarı girin ve klasörleri sırayla çalıştırın. Yanıtlardaki id'ler (mağaza siparişi, gönderi, fiyat, koşul) otomatik kaydedilir ve POST isteklerine `Idempotency-Key` eklenir.",
  reset: { summary: "Sandbox verisini sıfırla", description: "Hesabınızın tüm sandbox verisini siler. Yalnızca test anahtarları." },
};

const LABEL_CONTENT = { en, tr };

const indexOf = (blocks, id) => blocks.findIndex((block) => block.id === id);

/** The guides an account needs: production, label service, or both for System Admins. */
export function contentFor(base, locale, audience) {
  if (audience === "production") return base;
  const label = LABEL_CONTENT[locale] ?? en;
  const shipments = { id: "label-shipments", ...label.shipments };
  const storeOrders = { id: "store-orders", ...label.storeOrders };
  if (audience === "all") {
    const extra = {
      ...shipments,
      blocks: [...shipments.blocks, { table: label.scopes }, { table: label.webhooks.table }],
    };
    const guides = base.guides.flatMap((guide) => (guide.id === "shipping" ? [guide, extra, storeOrders] : [guide]));
    return { ...base, guides };
  }

  const change = {
    overview: () => label.overview,
    quickstart: () => label.quickstart,
    authentication: (blocks) => {
      const tables = [label.keys, label.scopes];
      return blocks.map((block) => (block.table ? { table: tables.shift() } : block));
    },
    sandbox: () => label.sandbox,
    conventions: (blocks) => [{ p: label.envelope }, ...blocks.slice(1, indexOf(blocks, "statuses"))],
    "rate-limits": (blocks) =>
      blocks.map((block) =>
        block.table
          ? { table: { ...block.table, rows: [...block.table.rows.slice(0, 2), label.limits] } }
          : block,
      ),
    idempotency: (blocks) =>
      blocks.map((block) => (block.list ? { list: [label.idempotency, ...block.list.slice(1)] } : block)),
    webhooks: (blocks) => [
      blocks[0],
      { table: label.webhooks.table },
      { h: label.webhooks.payloadTitle },
      { p: label.webhooks.payload },
      EVENT_EXAMPLE,
      ...blocks.slice(indexOf(blocks, "signature")),
    ],
    postman: () => [{ p: label.postman }, { postman: true }],
  };
  return {
    ...base,
    subtitle: label.subtitle,
    operations: { ...base.operations, "POST /sandbox/reset": label.reset },
    guides: base.guides
      .filter((guide) => guide.id !== "designs")
      .flatMap((guide) =>
        guide.id === "shipping"
          ? [shipments, storeOrders]
          : [{ ...guide, blocks: change[guide.id]?.(guide.blocks) ?? guide.blocks }],
      ),
  };
}
