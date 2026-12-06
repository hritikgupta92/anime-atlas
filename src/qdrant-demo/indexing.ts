import { QdrantClient } from '@qdrant/js-client-rest';
import "dotenv/config";
// Initialize the Qdrant client
const client = new QdrantClient({
    url: process.env.QDRANT_HOST, // Replace with your Qdrant server URL
    apiKey: process.env.QDRANT_API_KEY, // Optional: Add your API key if authentication is enabled
});


await client.createCollection("items",{
    vectors:{size:384,distance:"Cosine"},
});

const menuItems = [
    ["Pad Thai with Tofu", "Stir-fried rice noodles with tofu bean sprouts scallions and crushed peanuts in traditional tamarind sauce", "$13.95", "Noodles"],
    ["Grilled Salmon Fillet", "Wild-caught Atlantic salmon grilled with lemon butter and fresh herbs served with seasonal vegetables", "$24.50", "Seafood Entrees"],
    ["Mushroom Risotto", "Creamy arborio rice with mixed mushrooms parmesan truffle oil and fresh thyme", "$16.75", "Vegetarian"],
    ["Bibimbap Bowl", "Korean rice bowl with seasoned vegetables fried egg gochujang sauce and choice of protein", "$14.50", "Korean Bowls"],
    ["Falafel Wrap", "Crispy chickpea fritters with hummus tahini cucumber tomato and pickled vegetables in warm pita", "$11.25", "Mediterranean"],
    ["Shrimp Tacos", "Three soft tacos with grilled shrimp cabbage slaw chipotle aioli and fresh lime", "$13.00", "Tacos"],
    ["Vegetable Curry", "Mixed vegetables in aromatic coconut curry sauce with jasmine rice and naan bread", "$12.95", "Indian Curries"],
    ["Tuna Poke Bowl", "Fresh ahi tuna with avocado edamame cucumber seaweed salad over sushi rice with spicy mayo", "$16.50", "Poke Bowls"],
    ["Margherita Pizza", "Fresh mozzarella san marzano tomatoes basil and extra virgin olive oil on wood-fired crust", "$14.00", "Pizza"],
    ["Chicken Tikka Masala", "Tandoori chicken in creamy tomato sauce with aromatic spices served with basmati rice", "$15.95", "Indian Entrees"],
    ["Greek Salad", "Romaine lettuce tomatoes cucumbers kalamata olives feta cheese red onion with lemon oregano dressing", "$10.50", "Salads"],
    ["Lobster Roll", "Fresh Maine lobster meat with light mayo on toasted buttery roll served with chips", "$22.00", "Seafood Sandwiches"],
    ["Quinoa Buddha Bowl", "Organic quinoa with roasted chickpeas kale sweet potato tahini dressing and hemp seeds", "$13.50", "Healthy Bowls"],
    ["Beef Pho", "Traditional Vietnamese beef noodle soup with rice noodles fresh herbs bean sprouts and lime", "$12.75", "Noodle Soups"],
    ["Eggplant Parmesan", "Breaded eggplant layered with marinara mozzarella and parmesan served with pasta", "$15.25", "Italian Entrees"],
    ["Crab Cakes", "Maryland-style lump crab cakes with remoulade sauce and mixed greens", "$18.50", "Seafood Appetizers"],
    ["Tofu Stir Fry", "Crispy tofu with broccoli bell peppers snap peas in garlic ginger sauce over steamed rice", "$12.50", "Vegetarian Entrees"],
    ["Salmon Sushi Platter", "12 pieces of fresh salmon nigiri and sashimi with wasabi pickled ginger and soy sauce", "$19.95", "Sushi"],
    ["Caprese Sandwich", "Fresh mozzarella tomatoes basil pesto balsamic glaze on ciabatta bread", "$11.75", "Sandwiches"],
    ["Tom Yum Soup", "Spicy and sour Thai soup with shrimp lemongrass galangal mushrooms and kaffir lime leaves", "$11.50", "Soups"],
    ["Lentil Dal", "Red lentils simmered with turmeric cumin coriander served with rice and naan", "$11.95", "Vegan Entrees"],
    ["Fish and Chips", "Beer-battered cod with crispy fries malt vinegar and tartar sauce", "$16.00", "British Classics"],
    ["Veggie Burger", "House-made black bean and quinoa patty with avocado sprouts tomato on brioche bun", "$13.25", "Burgers"],
    ["Miso Ramen", "Rich miso broth with ramen noodles soft-boiled egg bamboo shoots nori and scallions", "$14.50", "Ramen"],
    ["Stuffed Bell Peppers", "Roasted bell peppers filled with rice vegetables herbs and melted cheese", "$13.75", "Vegetarian Entrees"],
    ["Scallop Risotto", "Pan-seared sea scallops over creamy parmesan risotto with white wine and lemon", "$26.50", "Seafood Specials"],
    ["Spring Rolls", "Fresh rice paper rolls with vegetables tofu rice noodles herbs and peanut dipping sauce", "$8.95", "Appetizers"],
    ["Oyster Po Boy", "Fried oysters with lettuce tomato pickles and remoulade on french bread", "$15.50", "Sandwiches"],
    ["Portobello Mushroom Steak", "Grilled portobello cap marinated in balsamic with roasted vegetables and quinoa", "$14.95", "Vegan Entrees"],
    ["Coconut Shrimp", "Jumbo shrimp breaded in shredded coconut served with sweet chili sauce", "$14.25", "Seafood Appetizers"],
];

const points = menuItems.map((menuItem, idx) => ({
    id: idx,
    vector: {
        text: `${menuItem[0]} ${menuItem[1]}`,
        model: "sentence-transformers/all-MiniLM-L6-v2",
    },
    payload: {
        item_name: menuItem[0],
        description: menuItem[1],
        price: menuItem[2],
        category: menuItem[3],
    },
}));


await client.upsert("items", { points });




// [0.02456082,-0.045583364,0.04611738,-0.012973943,0.045596223,0.03344761,-0.06440968,-0.02611118,0.005455653,-0.03051361,0.11277595,-0.07266276,-0.028505115,-0.09205232,0.00573045,-0.022517122,0.061387185,0.023901608,0.022040654,-0.05884813,-0.014394959,-0.0067208735,-0.06977423,0.008659483,0.05707756,0.0019369284,0.071908824,-0.009804823,-0.024484297,-0.09449712,-0.0066314447,0.0010232402,0.04163557,-0.025105344,-0.07586429,0.07267921,-0.025490442,-0.05507693,0.056681473,0.0109131215,-0.023710962,-0.034605756,0.102298535,-0.050247323,-0.08252391,-0.022409882,-0.079283305,0.022031642,0.065360725,-0.02587829,-0.035705056,-0.06296678,-0.009625018,0.05107212,-0.059748556,0.01969062,-0.015989011,0.034921855,-0.0386841,0.09260842,-0.010762153,-0.035248943,-0.02776567,-0.060769565,-0.041946366,0.010173268,-0.1460578,-0.017570863,-0.029777166,0.05572185,-0.015667072,0.041332673,0.046883177,0.0389693,-0.0075068446,0.034569792,-0.002242435,-0.008777613,0.034195274,-0.008937752,-0.025540948,0.12045202,0.039050993,-0.027949754,0.016951669,0.07075429,-0.10743571,0.045592684,0.0055029243,0.0048262426,0.070331156,0.060118474,-0.040707897,0.023976525,-0.02237864,0.11783367,0.019349588,-0.009420652,-0.024368985,-0.01663762,0.010878929,0.020434976,-0.048049472,-0.08997212,-0.087647334,0.03316589,-0.038127936,-0.0862905,0.037464242,-0.00863493,0.029565379,0.073363654,-0.095240034,-0.017014554,-0.055230007,-0.08809812,0.09710502,-0.034702882,-0.0610387,-0.027533233,-0.0042212,0.0039368463,-0.011276934,-0.047361985,-0.008430273,-0.05839135,0.08322984,7.0807026e-33,0.02520471,-0.06368976,-0.047014367,-0.053628195,0.053406637,-0.03855158,0.009673597,-0.052861914,-0.06991654,-0.032771885,-0.07882249,-0.053972963,-0.11330506,-0.009662697,0.054034192,0.009649976,0.010741861,0.07197962,0.08439359,-0.06783315,0.010603705,0.03257675,-0.058037642,-0.019774206,-0.003545809,0.02683197,0.06476327,-0.040538296,0.02428858,0.0023311514,0.03506386,0.06872367,0.034711525,0.0019956375,-0.044284984,-0.057742413,-0.008500807,-0.013710105,0.050553545,0.01703115,0.046019603,0.09612189,-0.03520551,0.0018768373,-0.090787046,-0.028084408,0.05939912,0.046804633,0.052229945,-0.01951704,-0.05357174,0.018752329,0.036830503,0.048862647,0.037632473,-0.0035526068,0.008932698,0.005331173,-0.02440886,0.007266406,-0.0059247883,0.03203857,0.022109468,0.05310217,-0.0378456,-0.02493438,-0.16562171,-0.07798907,0.0833167,0.010866016,0.037048854,-0.07756984,-0.048396245,-0.05327678,-0.026820483,-0.058601532,-0.024788823,0.006244607,-0.01626729,0.06005307,0.03713169,-0.011635826,-0.015416307,0.07042468,-0.012420089,0.05798373,-0.07300564,0.025345782,0.04756693,-0.013529817,-0.015399908,-0.020118885,0.009549552,0.025304066,-0.059960347,-5.542218e-33,0.08809676,-0.0021137996,0.030092167,0.07887155,-0.0050729415,0.003192607,-0.08761098,0.03554945,0.00003330743,-0.01197534,-0.0031528817,-0.016124362,-0.030193606,-0.040627956,-0.031828314,0.103898495,0.086985655,0.07093453,-0.010458497,-0.008557829,-0.01833629,0.045964383,0.0034527422,0.024735432,-0.018997544,-0.024188226,0.07874138,0.025181454,-0.08352008,0.0389748,0.051700268,-0.093181856,0.03146537,-0.004205306,-0.008238963,-0.015782952,0.013393749,-0.09566932,0.055971384,0.06538102,0.04126348,-0.029627206,-0.0032191982,0.029410105,-0.019629113,-0.059179936,-0.044781964,-0.023646059,-0.06462343,-0.030838715,0.02421666,-0.0702825,0.0426915,0.0077146995,-0.06448753,-0.04211978,-0.045737438,0.010647848,-0.05886326,-0.068504214,-0.052718513,0.05395333,-0.0905433,-0.049466092,0.06807172,0.069265164,-0.056416076,-0.07283958,0.0064763566,0.06956954,-0.028745001,0.012097083,0.035500485,0.095071666,0.06179448,-0.022090768,0.047775444,0.03215227,0.07628569,0.115328655,0.0125885345,0.0081104925,-0.02900635,-0.044604015,0.050693825,0.04088073,-0.06824777,0.08753148,0.030600974,0.14763464,0.020301208,0.027928442,0.04850013,0.065667115,0.13499163,-2.5865063e-8,0.026015822,-0.082044326,-0.06746152,0.032386433,-0.07825307,-0.05212493,0.099184446,0.01652044,0.056292865,0.00031217508,-0.033619825,0.08693805,-0.028655918,0.09498286,-0.000057424633,0.020549161,0.09129443,0.058895286,0.00320309,-0.008276952,-0.0072572003,0.0325364,0.05334748,-0.01927778,0.050065503,0.02678937,-0.017713469,-0.010036068,-0.023511877,0.095938936,-0.026775194,-0.03560121,0.014354044,-0.028853023,0.04435881,0.08498418,-0.08795973,-0.028807571,0.0056240214,-0.03308075,0.02215228,0.024512459,0.0043503325,-0.007737893,-0.08044361,-0.098336615,-0.04615053,0.047698934,0.039693255,-0.019488983,-0.008146764,-0.027734634,0.037531517,-0.012577613,0.012862253,0.0029680321,0.10711666,-0.016311785,0.007115936,-0.008029978,0.04208771,0.04894534,0.034130707,-0.047693115]