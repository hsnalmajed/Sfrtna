// A curated list of major world airports used for the origin/destination
// autocomplete on both search forms. Searching by city ("الرياض") or country
// ("السعودية") surfaces the matching airport(s) — real IATA codes, so the
// selected value plugs straight into resolveIata() in flights.ts.
import { searchMatches } from "@/lib/search";

export interface Airport {
  iata: string;
  nameAr: string;
  nameEn: string;
  cityAr: string;
  cityEn: string;
  countryAr: string;
  countryEn: string;
}

export const AIRPORTS: Airport[] = [
  // Saudi Arabia
  { iata: "RUH", nameAr: "مطار الملك خالد الدولي", nameEn: "King Khalid International Airport", cityAr: "الرياض", cityEn: "Riyadh", countryAr: "السعودية", countryEn: "Saudi Arabia" },
  { iata: "JED", nameAr: "مطار الملك عبدالعزيز الدولي", nameEn: "King Abdulaziz International Airport", cityAr: "جدة", cityEn: "Jeddah", countryAr: "السعودية", countryEn: "Saudi Arabia" },
  { iata: "DMM", nameAr: "مطار الملك فهد الدولي", nameEn: "King Fahd International Airport", cityAr: "الدمام", cityEn: "Dammam", countryAr: "السعودية", countryEn: "Saudi Arabia" },
  { iata: "MED", nameAr: "مطار الأمير محمد بن عبدالعزيز الدولي", nameEn: "Prince Mohammad bin Abdulaziz Airport", cityAr: "المدينة المنورة", cityEn: "Medina", countryAr: "السعودية", countryEn: "Saudi Arabia" },
  { iata: "AHB", nameAr: "مطار أبها الإقليمي", nameEn: "Abha International Airport", cityAr: "أبها", cityEn: "Abha", countryAr: "السعودية", countryEn: "Saudi Arabia" },
  { iata: "TIF", nameAr: "مطار الطائف الإقليمي", nameEn: "Taif Regional Airport", cityAr: "الطائف", cityEn: "Taif", countryAr: "السعودية", countryEn: "Saudi Arabia" },
  { iata: "GIZ", nameAr: "مطار جازان الإقليمي", nameEn: "Jazan Regional Airport", cityAr: "جازان", cityEn: "Jazan", countryAr: "السعودية", countryEn: "Saudi Arabia" },
  { iata: "YNB", nameAr: "مطار ينبع", nameEn: "Yanbu Airport", cityAr: "ينبع", cityEn: "Yanbu", countryAr: "السعودية", countryEn: "Saudi Arabia" },
  { iata: "ELQ", nameAr: "مطار الأمير نايف بن عبدالعزيز الإقليمي", nameEn: "Prince Naif bin Abdulaziz Airport", cityAr: "القصيم (بريدة)", cityEn: "Qassim (Buraydah)", countryAr: "السعودية", countryEn: "Saudi Arabia" },
  { iata: "TUU", nameAr: "مطار تبوك الإقليمي", nameEn: "Tabuk Regional Airport", cityAr: "تبوك", cityEn: "Tabuk", countryAr: "السعودية", countryEn: "Saudi Arabia" },
  { iata: "AJF", nameAr: "مطار الجوف الإقليمي", nameEn: "Al Jouf Airport", cityAr: "سكاكا", cityEn: "Sakaka", countryAr: "السعودية", countryEn: "Saudi Arabia" },
  { iata: "HAS", nameAr: "مطار حائل الإقليمي", nameEn: "Hail Regional Airport", cityAr: "حائل", cityEn: "Hail", countryAr: "السعودية", countryEn: "Saudi Arabia" },
  { iata: "AQI", nameAr: "مطار الأحساء", nameEn: "Al Ahsa Airport", cityAr: "الأحساء", cityEn: "Al Ahsa", countryAr: "السعودية", countryEn: "Saudi Arabia" },
  { iata: "NUM", nameAr: "مطار نجران الإقليمي", nameEn: "Najran Airport", cityAr: "نجران", cityEn: "Najran", countryAr: "السعودية", countryEn: "Saudi Arabia" },

  // Gulf & Levant
  { iata: "DXB", nameAr: "مطار دبي الدولي", nameEn: "Dubai International Airport", cityAr: "دبي", cityEn: "Dubai", countryAr: "الإمارات", countryEn: "United Arab Emirates" },
  { iata: "DWC", nameAr: "مطار آل مكتوم الدولي", nameEn: "Al Maktoum International Airport", cityAr: "دبي", cityEn: "Dubai", countryAr: "الإمارات", countryEn: "United Arab Emirates" },
  { iata: "AUH", nameAr: "مطار أبوظبي الدولي", nameEn: "Abu Dhabi International Airport", cityAr: "أبوظبي", cityEn: "Abu Dhabi", countryAr: "الإمارات", countryEn: "United Arab Emirates" },
  { iata: "SHJ", nameAr: "مطار الشارقة الدولي", nameEn: "Sharjah International Airport", cityAr: "الشارقة", cityEn: "Sharjah", countryAr: "الإمارات", countryEn: "United Arab Emirates" },
  { iata: "RKT", nameAr: "مطار رأس الخيمة الدولي", nameEn: "Ras Al Khaimah International Airport", cityAr: "رأس الخيمة", cityEn: "Ras Al Khaimah", countryAr: "الإمارات", countryEn: "United Arab Emirates" },
  { iata: "DOH", nameAr: "مطار حمد الدولي", nameEn: "Hamad International Airport", cityAr: "الدوحة", cityEn: "Doha", countryAr: "قطر", countryEn: "Qatar" },
  { iata: "KWI", nameAr: "مطار الكويت الدولي", nameEn: "Kuwait International Airport", cityAr: "الكويت", cityEn: "Kuwait City", countryAr: "الكويت", countryEn: "Kuwait" },
  { iata: "BAH", nameAr: "مطار البحرين الدولي", nameEn: "Bahrain International Airport", cityAr: "المنامة", cityEn: "Manama", countryAr: "البحرين", countryEn: "Bahrain" },
  { iata: "MCT", nameAr: "مطار مسقط الدولي", nameEn: "Muscat International Airport", cityAr: "مسقط", cityEn: "Muscat", countryAr: "عُمان", countryEn: "Oman" },
  { iata: "SLL", nameAr: "مطار صلالة", nameEn: "Salalah Airport", cityAr: "صلالة", cityEn: "Salalah", countryAr: "عُمان", countryEn: "Oman" },
  { iata: "AMM", nameAr: "مطار الملكة علياء الدولي", nameEn: "Queen Alia International Airport", cityAr: "عمّان", cityEn: "Amman", countryAr: "الأردن", countryEn: "Jordan" },
  { iata: "AQJ", nameAr: "مطار الملك حسين الدولي", nameEn: "King Hussein International Airport", cityAr: "العقبة", cityEn: "Aqaba", countryAr: "الأردن", countryEn: "Jordan" },
  { iata: "BEY", nameAr: "مطار بيروت رفيق الحريري الدولي", nameEn: "Beirut–Rafic Hariri International Airport", cityAr: "بيروت", cityEn: "Beirut", countryAr: "لبنان", countryEn: "Lebanon" },
  { iata: "TLV", nameAr: "مطار بن غوريون", nameEn: "Ben Gurion Airport", cityAr: "تل أبيب", cityEn: "Tel Aviv", countryAr: "فلسطين المحتلة", countryEn: "Israel" },
  { iata: "BGW", nameAr: "مطار بغداد الدولي", nameEn: "Baghdad International Airport", cityAr: "بغداد", cityEn: "Baghdad", countryAr: "العراق", countryEn: "Iraq" },
  { iata: "EBL", nameAr: "مطار أربيل الدولي", nameEn: "Erbil International Airport", cityAr: "أربيل", cityEn: "Erbil", countryAr: "العراق", countryEn: "Iraq" },
  { iata: "BSR", nameAr: "مطار البصرة الدولي", nameEn: "Basra International Airport", cityAr: "البصرة", cityEn: "Basra", countryAr: "العراق", countryEn: "Iraq" },
  { iata: "NJF", nameAr: "مطار النجف الدولي", nameEn: "Najaf International Airport", cityAr: "النجف", cityEn: "Najaf", countryAr: "العراق", countryEn: "Iraq" },
  { iata: "SAH", nameAr: "مطار صنعاء الدولي", nameEn: "Sana'a International Airport", cityAr: "صنعاء", cityEn: "Sana'a", countryAr: "اليمن", countryEn: "Yemen" },

  // Egypt & North Africa
  { iata: "CAI", nameAr: "مطار القاهرة الدولي", nameEn: "Cairo International Airport", cityAr: "القاهرة", cityEn: "Cairo", countryAr: "مصر", countryEn: "Egypt" },
  { iata: "HRG", nameAr: "مطار الغردقة الدولي", nameEn: "Hurghada International Airport", cityAr: "الغردقة", cityEn: "Hurghada", countryAr: "مصر", countryEn: "Egypt" },
  { iata: "SSH", nameAr: "مطار شرم الشيخ الدولي", nameEn: "Sharm El Sheikh International Airport", cityAr: "شرم الشيخ", cityEn: "Sharm El Sheikh", countryAr: "مصر", countryEn: "Egypt" },
  { iata: "LXR", nameAr: "مطار الأقصر الدولي", nameEn: "Luxor International Airport", cityAr: "الأقصر", cityEn: "Luxor", countryAr: "مصر", countryEn: "Egypt" },
  { iata: "HBE", nameAr: "مطار برج العرب الدولي", nameEn: "Borg El Arab Airport", cityAr: "الإسكندرية", cityEn: "Alexandria", countryAr: "مصر", countryEn: "Egypt" },
  { iata: "CMN", nameAr: "مطار محمد الخامس الدولي", nameEn: "Mohammed V International Airport", cityAr: "الدار البيضاء", cityEn: "Casablanca", countryAr: "المغرب", countryEn: "Morocco" },
  { iata: "RAK", nameAr: "مطار مراكش المنارة", nameEn: "Marrakesh Menara Airport", cityAr: "مراكش", cityEn: "Marrakesh", countryAr: "المغرب", countryEn: "Morocco" },
  { iata: "RBA", nameAr: "مطار الرباط سلا", nameEn: "Rabat–Salé Airport", cityAr: "الرباط", cityEn: "Rabat", countryAr: "المغرب", countryEn: "Morocco" },
  { iata: "TUN", nameAr: "مطار تونس قرطاج الدولي", nameEn: "Tunis–Carthage International Airport", cityAr: "تونس", cityEn: "Tunis", countryAr: "تونس", countryEn: "Tunisia" },
  { iata: "ALG", nameAr: "مطار الجزائر الدولي", nameEn: "Algiers International Airport", cityAr: "الجزائر", cityEn: "Algiers", countryAr: "الجزائر", countryEn: "Algeria" },
  { iata: "TIP", nameAr: "مطار طرابلس الدولي", nameEn: "Tripoli International Airport", cityAr: "طرابلس", cityEn: "Tripoli", countryAr: "ليبيا", countryEn: "Libya" },
  { iata: "KRT", nameAr: "مطار الخرطوم الدولي", nameEn: "Khartoum International Airport", cityAr: "الخرطوم", cityEn: "Khartoum", countryAr: "السودان", countryEn: "Sudan" },

  // Turkey & the Caucasus
  { iata: "IST", nameAr: "مطار إسطنبول", nameEn: "Istanbul Airport", cityAr: "إسطنبول", cityEn: "Istanbul", countryAr: "تركيا", countryEn: "Turkey" },
  { iata: "SAW", nameAr: "مطار صبيحة كوكجن", nameEn: "Sabiha Gökçen Airport", cityAr: "إسطنبول", cityEn: "Istanbul", countryAr: "تركيا", countryEn: "Turkey" },
  { iata: "AYT", nameAr: "مطار أنطاليا", nameEn: "Antalya Airport", cityAr: "أنطاليا", cityEn: "Antalya", countryAr: "تركيا", countryEn: "Turkey" },
  { iata: "ESB", nameAr: "مطار أنقرة إسنبوغا", nameEn: "Ankara Esenboğa Airport", cityAr: "أنقرة", cityEn: "Ankara", countryAr: "تركيا", countryEn: "Turkey" },
  { iata: "ADB", nameAr: "مطار إزمير عدنان مندريس", nameEn: "İzmir Adnan Menderes Airport", cityAr: "إزمير", cityEn: "Izmir", countryAr: "تركيا", countryEn: "Turkey" },
  { iata: "GYD", nameAr: "مطار حيدر علييف الدولي", nameEn: "Heydar Aliyev International Airport", cityAr: "باكو", cityEn: "Baku", countryAr: "أذربيجان", countryEn: "Azerbaijan" },
  { iata: "TBS", nameAr: "مطار تبليسي الدولي", nameEn: "Tbilisi International Airport", cityAr: "تبليسي", cityEn: "Tbilisi", countryAr: "جورجيا", countryEn: "Georgia" },
  { iata: "BUS", nameAr: "مطار باتومي الدولي", nameEn: "Batumi International Airport", cityAr: "باتومي", cityEn: "Batumi", countryAr: "جورجيا", countryEn: "Georgia" },
  { iata: "EVN", nameAr: "مطار زفارتنوتس الدولي", nameEn: "Zvartnots International Airport", cityAr: "يريفان", cityEn: "Yerevan", countryAr: "أرمينيا", countryEn: "Armenia" },

  // South & Central Asia
  { iata: "DEL", nameAr: "مطار إنديرا غاندي الدولي", nameEn: "Indira Gandhi International Airport", cityAr: "دلهي", cityEn: "Delhi", countryAr: "الهند", countryEn: "India" },
  { iata: "BOM", nameAr: "مطار تشاتراباتي شيفاجي", nameEn: "Chhatrapati Shivaji Maharaj Airport", cityAr: "مومباي", cityEn: "Mumbai", countryAr: "الهند", countryEn: "India" },
  { iata: "BLR", nameAr: "مطار كيمبيغودا الدولي", nameEn: "Kempegowda International Airport", cityAr: "بنغالورو", cityEn: "Bengaluru", countryAr: "الهند", countryEn: "India" },
  { iata: "HYD", nameAr: "مطار راجيف غاندي الدولي", nameEn: "Rajiv Gandhi International Airport", cityAr: "حيدر أباد", cityEn: "Hyderabad", countryAr: "الهند", countryEn: "India" },
  { iata: "COK", nameAr: "مطار كوتشي الدولي", nameEn: "Cochin International Airport", cityAr: "كوتشي", cityEn: "Kochi", countryAr: "الهند", countryEn: "India" },
  { iata: "CMB", nameAr: "مطار باندارانايكه الدولي", nameEn: "Bandaranaike International Airport", cityAr: "كولومبو", cityEn: "Colombo", countryAr: "سريلانكا", countryEn: "Sri Lanka" },
  { iata: "DAC", nameAr: "مطار شاه جلال الدولي", nameEn: "Hazrat Shahjalal International Airport", cityAr: "دكا", cityEn: "Dhaka", countryAr: "بنغلاديش", countryEn: "Bangladesh" },
  { iata: "KHI", nameAr: "مطار جناح الدولي", nameEn: "Jinnah International Airport", cityAr: "كراتشي", cityEn: "Karachi", countryAr: "باكستان", countryEn: "Pakistan" },
  { iata: "LHE", nameAr: "مطار علامة إقبال الدولي", nameEn: "Allama Iqbal International Airport", cityAr: "لاهور", cityEn: "Lahore", countryAr: "باكستان", countryEn: "Pakistan" },
  { iata: "ISB", nameAr: "مطار إسلام آباد الدولي", nameEn: "Islamabad International Airport", cityAr: "إسلام آباد", cityEn: "Islamabad", countryAr: "باكستان", countryEn: "Pakistan" },
  { iata: "KTM", nameAr: "مطار تريبوفان الدولي", nameEn: "Tribhuvan International Airport", cityAr: "كاتماندو", cityEn: "Kathmandu", countryAr: "نيبال", countryEn: "Nepal" },
  { iata: "MLE", nameAr: "مطار فيلانا الدولي", nameEn: "Velana International Airport", cityAr: "مالِه", cityEn: "Malé", countryAr: "المالديف", countryEn: "Maldives" },

  // Southeast Asia
  { iata: "BKK", nameAr: "مطار سوفارنابومي", nameEn: "Suvarnabhumi Airport", cityAr: "بانكوك", cityEn: "Bangkok", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "DMK", nameAr: "مطار دون موينغ", nameEn: "Don Mueang International Airport", cityAr: "بانكوك", cityEn: "Bangkok", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "HKT", nameAr: "مطار فوكيت الدولي", nameEn: "Phuket International Airport", cityAr: "فوكيت", cityEn: "Phuket", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "USM", nameAr: "مطار كوه سامويْ", nameEn: "Samui Airport", cityAr: "كوه سامويْ", cityEn: "Koh Samui", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "SIN", nameAr: "مطار سنغافورة تشانغي", nameEn: "Singapore Changi Airport", cityAr: "سنغافورة", cityEn: "Singapore", countryAr: "سنغافورة", countryEn: "Singapore" },
  { iata: "KUL", nameAr: "مطار كوالالمبور الدولي", nameEn: "Kuala Lumpur International Airport", cityAr: "كوالالمبور", cityEn: "Kuala Lumpur", countryAr: "ماليزيا", countryEn: "Malaysia" },
  { iata: "CGK", nameAr: "مطار سوكارنو هاتا الدولي", nameEn: "Soekarno–Hatta International Airport", cityAr: "جاكرتا", cityEn: "Jakarta", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "DPS", nameAr: "مطار نغوراه راي الدولي", nameEn: "Ngurah Rai International Airport", cityAr: "بالي (دنباسار)", cityEn: "Bali (Denpasar)", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "MNL", nameAr: "مطار نينوي أكينو الدولي", nameEn: "Ninoy Aquino International Airport", cityAr: "مانيلا", cityEn: "Manila", countryAr: "الفلبين", countryEn: "Philippines" },
  { iata: "CEB", nameAr: "مطار ماكتان سيبو الدولي", nameEn: "Mactan–Cebu International Airport", cityAr: "سيبو", cityEn: "Cebu", countryAr: "الفلبين", countryEn: "Philippines" },
  { iata: "SGN", nameAr: "مطار تان سون نهت الدولي", nameEn: "Tan Son Nhat International Airport", cityAr: "هو تشي مِنه", cityEn: "Ho Chi Minh City", countryAr: "فيتنام", countryEn: "Vietnam" },
  { iata: "HAN", nameAr: "مطار نوي باي الدولي", nameEn: "Noi Bai International Airport", cityAr: "هانوي", cityEn: "Hanoi", countryAr: "فيتنام", countryEn: "Vietnam" },
  { iata: "RGN", nameAr: "مطار يانغون الدولي", nameEn: "Yangon International Airport", cityAr: "يانغون", cityEn: "Yangon", countryAr: "ميانمار", countryEn: "Myanmar" },
  { iata: "PNH", nameAr: "مطار بنوم بنه الدولي", nameEn: "Phnom Penh International Airport", cityAr: "بنوم بنه", cityEn: "Phnom Penh", countryAr: "كمبوديا", countryEn: "Cambodia" },

  // East Asia
  { iata: "NRT", nameAr: "مطار ناريتا الدولي", nameEn: "Narita International Airport", cityAr: "طوكيو", cityEn: "Tokyo", countryAr: "اليابان", countryEn: "Japan" },
  { iata: "HND", nameAr: "مطار هانيدا", nameEn: "Haneda Airport", cityAr: "طوكيو", cityEn: "Tokyo", countryAr: "اليابان", countryEn: "Japan" },
  { iata: "KIX", nameAr: "مطار كانساي الدولي", nameEn: "Kansai International Airport", cityAr: "أوساكا", cityEn: "Osaka", countryAr: "اليابان", countryEn: "Japan" },
  { iata: "ICN", nameAr: "مطار إنتشون الدولي", nameEn: "Incheon International Airport", cityAr: "سيول", cityEn: "Seoul", countryAr: "كوريا الجنوبية", countryEn: "South Korea" },
  { iata: "PEK", nameAr: "مطار بكين العاصمة الدولي", nameEn: "Beijing Capital International Airport", cityAr: "بكين", cityEn: "Beijing", countryAr: "الصين", countryEn: "China" },
  { iata: "PVG", nameAr: "مطار شنغهاي بودونغ الدولي", nameEn: "Shanghai Pudong International Airport", cityAr: "شنغهاي", cityEn: "Shanghai", countryAr: "الصين", countryEn: "China" },
  { iata: "CAN", nameAr: "مطار قوانغتشو بايون الدولي", nameEn: "Guangzhou Baiyun International Airport", cityAr: "قوانغتشو", cityEn: "Guangzhou", countryAr: "الصين", countryEn: "China" },
  { iata: "HKG", nameAr: "مطار هونغ كونغ الدولي", nameEn: "Hong Kong International Airport", cityAr: "هونغ كونغ", cityEn: "Hong Kong", countryAr: "هونغ كونغ", countryEn: "Hong Kong" },
  { iata: "TPE", nameAr: "مطار تايوان تاويوان الدولي", nameEn: "Taiwan Taoyuan International Airport", cityAr: "تايبيه", cityEn: "Taipei", countryAr: "تايوان", countryEn: "Taiwan" },

  // Oceania
  { iata: "SYD", nameAr: "مطار سيدني كينغسفورد سميث", nameEn: "Sydney Kingsford Smith Airport", cityAr: "سيدني", cityEn: "Sydney", countryAr: "أستراليا", countryEn: "Australia" },
  { iata: "MEL", nameAr: "مطار ملبورن", nameEn: "Melbourne Airport", cityAr: "ملبورن", cityEn: "Melbourne", countryAr: "أستراليا", countryEn: "Australia" },
  { iata: "BNE", nameAr: "مطار بريزبن", nameEn: "Brisbane Airport", cityAr: "بريزبن", cityEn: "Brisbane", countryAr: "أستراليا", countryEn: "Australia" },
  { iata: "AKL", nameAr: "مطار أوكلاند", nameEn: "Auckland Airport", cityAr: "أوكلاند", cityEn: "Auckland", countryAr: "نيوزيلندا", countryEn: "New Zealand" },

  // Europe
  { iata: "LHR", nameAr: "مطار هيثرو", nameEn: "Heathrow Airport", cityAr: "لندن", cityEn: "London", countryAr: "بريطانيا", countryEn: "United Kingdom" },
  { iata: "LGW", nameAr: "مطار غاتويك", nameEn: "Gatwick Airport", cityAr: "لندن", cityEn: "London", countryAr: "بريطانيا", countryEn: "United Kingdom" },
  { iata: "MAN", nameAr: "مطار مانشستر", nameEn: "Manchester Airport", cityAr: "مانشستر", cityEn: "Manchester", countryAr: "بريطانيا", countryEn: "United Kingdom" },
  { iata: "EDI", nameAr: "مطار إدنبرة", nameEn: "Edinburgh Airport", cityAr: "إدنبرة", cityEn: "Edinburgh", countryAr: "بريطانيا", countryEn: "United Kingdom" },
  { iata: "CDG", nameAr: "مطار شارل ديغول", nameEn: "Charles de Gaulle Airport", cityAr: "باريس", cityEn: "Paris", countryAr: "فرنسا", countryEn: "France" },
  { iata: "ORY", nameAr: "مطار أورلي", nameEn: "Orly Airport", cityAr: "باريس", cityEn: "Paris", countryAr: "فرنسا", countryEn: "France" },
  { iata: "NCE", nameAr: "مطار نيس كوت دازور", nameEn: "Nice Côte d'Azur Airport", cityAr: "نيس", cityEn: "Nice", countryAr: "فرنسا", countryEn: "France" },
  { iata: "FRA", nameAr: "مطار فرانكفورت", nameEn: "Frankfurt Airport", cityAr: "فرانكفورت", cityEn: "Frankfurt", countryAr: "ألمانيا", countryEn: "Germany" },
  { iata: "MUC", nameAr: "مطار ميونخ", nameEn: "Munich Airport", cityAr: "ميونخ", cityEn: "Munich", countryAr: "ألمانيا", countryEn: "Germany" },
  { iata: "BER", nameAr: "مطار برلين براندنبورغ", nameEn: "Berlin Brandenburg Airport", cityAr: "برلين", cityEn: "Berlin", countryAr: "ألمانيا", countryEn: "Germany" },
  { iata: "AMS", nameAr: "مطار أمستردام سخيبول", nameEn: "Amsterdam Schiphol Airport", cityAr: "أمستردام", cityEn: "Amsterdam", countryAr: "هولندا", countryEn: "Netherlands" },
  { iata: "MAD", nameAr: "مطار مدريد باراخاس", nameEn: "Madrid–Barajas Airport", cityAr: "مدريد", cityEn: "Madrid", countryAr: "إسبانيا", countryEn: "Spain" },
  { iata: "BCN", nameAr: "مطار برشلونة الدولي", nameEn: "Barcelona–El Prat Airport", cityAr: "برشلونة", cityEn: "Barcelona", countryAr: "إسبانيا", countryEn: "Spain" },
  { iata: "AGP", nameAr: "مطار مالقة كوستا ديل سول", nameEn: "Málaga Airport", cityAr: "مالقة", cityEn: "Málaga", countryAr: "إسبانيا", countryEn: "Spain" },
  { iata: "FCO", nameAr: "مطار روما فيوميتشينو", nameEn: "Rome Fiumicino Airport", cityAr: "روما", cityEn: "Rome", countryAr: "إيطاليا", countryEn: "Italy" },
  { iata: "MXP", nameAr: "مطار ميلانو مالبنسا", nameEn: "Milan Malpensa Airport", cityAr: "ميلانو", cityEn: "Milan", countryAr: "إيطاليا", countryEn: "Italy" },
  { iata: "VCE", nameAr: "مطار البندقية ماركو بولو", nameEn: "Venice Marco Polo Airport", cityAr: "البندقية", cityEn: "Venice", countryAr: "إيطاليا", countryEn: "Italy" },
  { iata: "ZRH", nameAr: "مطار زيورخ", nameEn: "Zurich Airport", cityAr: "زيورخ", cityEn: "Zurich", countryAr: "سويسرا", countryEn: "Switzerland" },
  { iata: "GVA", nameAr: "مطار جنيف", nameEn: "Geneva Airport", cityAr: "جنيف", cityEn: "Geneva", countryAr: "سويسرا", countryEn: "Switzerland" },
  { iata: "VIE", nameAr: "مطار فيينا الدولي", nameEn: "Vienna International Airport", cityAr: "فيينا", cityEn: "Vienna", countryAr: "النمسا", countryEn: "Austria" },
  { iata: "BRU", nameAr: "مطار بروكسل", nameEn: "Brussels Airport", cityAr: "بروكسل", cityEn: "Brussels", countryAr: "بلجيكا", countryEn: "Belgium" },
  { iata: "CPH", nameAr: "مطار كوبنهاغن", nameEn: "Copenhagen Airport", cityAr: "كوبنهاغن", cityEn: "Copenhagen", countryAr: "الدنمارك", countryEn: "Denmark" },
  { iata: "OSL", nameAr: "مطار أوسلو", nameEn: "Oslo Airport", cityAr: "أوسلو", cityEn: "Oslo", countryAr: "النرويج", countryEn: "Norway" },
  { iata: "ARN", nameAr: "مطار ستوكهولم أرلاندا", nameEn: "Stockholm Arlanda Airport", cityAr: "ستوكهولم", cityEn: "Stockholm", countryAr: "السويد", countryEn: "Sweden" },
  { iata: "HEL", nameAr: "مطار هلسنكي", nameEn: "Helsinki Airport", cityAr: "هلسنكي", cityEn: "Helsinki", countryAr: "فنلندا", countryEn: "Finland" },
  { iata: "KEF", nameAr: "مطار كيفلافيك الدولي", nameEn: "Keflavík International Airport", cityAr: "ريكيافيك", cityEn: "Reykjavík", countryAr: "آيسلندا", countryEn: "Iceland" },
  { iata: "DUB", nameAr: "مطار دبلن", nameEn: "Dublin Airport", cityAr: "دبلن", cityEn: "Dublin", countryAr: "أيرلندا", countryEn: "Ireland" },
  { iata: "LIS", nameAr: "مطار لشبونة", nameEn: "Lisbon Airport", cityAr: "لشبونة", cityEn: "Lisbon", countryAr: "البرتغال", countryEn: "Portugal" },
  { iata: "OPO", nameAr: "مطار بورتو", nameEn: "Porto Airport", cityAr: "بورتو", cityEn: "Porto", countryAr: "البرتغال", countryEn: "Portugal" },
  { iata: "ATH", nameAr: "مطار أثينا الدولي", nameEn: "Athens International Airport", cityAr: "أثينا", cityEn: "Athens", countryAr: "اليونان", countryEn: "Greece" },
  { iata: "JTR", nameAr: "مطار سانتوريني", nameEn: "Santorini Airport", cityAr: "سانتوريني", cityEn: "Santorini", countryAr: "اليونان", countryEn: "Greece" },
  { iata: "WAW", nameAr: "مطار وارسو شوبان", nameEn: "Warsaw Chopin Airport", cityAr: "وارسو", cityEn: "Warsaw", countryAr: "بولندا", countryEn: "Poland" },
  { iata: "PRG", nameAr: "مطار براغ فاتسلاف هافل", nameEn: "Václav Havel Airport Prague", cityAr: "براغ", cityEn: "Prague", countryAr: "التشيك", countryEn: "Czechia" },
  { iata: "BUD", nameAr: "مطار بودابست", nameEn: "Budapest Ferenc Liszt Airport", cityAr: "بودابست", cityEn: "Budapest", countryAr: "المجر", countryEn: "Hungary" },
  { iata: "OTP", nameAr: "مطار بوخارست هنري كواندا", nameEn: "Henri Coandă International Airport", cityAr: "بوخارست", cityEn: "Bucharest", countryAr: "رومانيا", countryEn: "Romania" },
  { iata: "SOF", nameAr: "مطار صوفيا", nameEn: "Sofia Airport", cityAr: "صوفيا", cityEn: "Sofia", countryAr: "بلغاريا", countryEn: "Bulgaria" },
  { iata: "DBV", nameAr: "مطار دوبروفنيك", nameEn: "Dubrovnik Airport", cityAr: "دوبروفنيك", cityEn: "Dubrovnik", countryAr: "كرواتيا", countryEn: "Croatia" },
  { iata: "SVO", nameAr: "مطار موسكو شيريميتيفو", nameEn: "Sheremetyevo International Airport", cityAr: "موسكو", cityEn: "Moscow", countryAr: "روسيا", countryEn: "Russia" },
  { iata: "KBP", nameAr: "مطار كييف بوريسبيل", nameEn: "Kyiv Boryspil International Airport", cityAr: "كييف", cityEn: "Kyiv", countryAr: "أوكرانيا", countryEn: "Ukraine" },

  // Americas
  { iata: "JFK", nameAr: "مطار جون كينيدي الدولي", nameEn: "John F. Kennedy International Airport", cityAr: "نيويورك", cityEn: "New York", countryAr: "الولايات المتحدة", countryEn: "United States" },
  { iata: "EWR", nameAr: "مطار نيوارك ليبرتي", nameEn: "Newark Liberty International Airport", cityAr: "نيويورك", cityEn: "New York", countryAr: "الولايات المتحدة", countryEn: "United States" },
  { iata: "LAX", nameAr: "مطار لوس أنجلوس الدولي", nameEn: "Los Angeles International Airport", cityAr: "لوس أنجلوس", cityEn: "Los Angeles", countryAr: "الولايات المتحدة", countryEn: "United States" },
  { iata: "SFO", nameAr: "مطار سان فرانسيسكو الدولي", nameEn: "San Francisco International Airport", cityAr: "سان فرانسيسكو", cityEn: "San Francisco", countryAr: "الولايات المتحدة", countryEn: "United States" },
  { iata: "ORD", nameAr: "مطار أوهير الدولي", nameEn: "O'Hare International Airport", cityAr: "شيكاغو", cityEn: "Chicago", countryAr: "الولايات المتحدة", countryEn: "United States" },
  { iata: "MIA", nameAr: "مطار ميامي الدولي", nameEn: "Miami International Airport", cityAr: "ميامي", cityEn: "Miami", countryAr: "الولايات المتحدة", countryEn: "United States" },
  { iata: "ATL", nameAr: "مطار أتلانتا الدولي", nameEn: "Hartsfield–Jackson Atlanta Airport", cityAr: "أتلانتا", cityEn: "Atlanta", countryAr: "الولايات المتحدة", countryEn: "United States" },
  { iata: "IAD", nameAr: "مطار واشنطن دالاس الدولي", nameEn: "Washington Dulles International Airport", cityAr: "واشنطن", cityEn: "Washington, D.C.", countryAr: "الولايات المتحدة", countryEn: "United States" },
  { iata: "SEA", nameAr: "مطار سياتل تاكوما", nameEn: "Seattle–Tacoma International Airport", cityAr: "سياتل", cityEn: "Seattle", countryAr: "الولايات المتحدة", countryEn: "United States" },
  { iata: "BOS", nameAr: "مطار بوسطن لوغان", nameEn: "Boston Logan International Airport", cityAr: "بوسطن", cityEn: "Boston", countryAr: "الولايات المتحدة", countryEn: "United States" },
  { iata: "YYZ", nameAr: "مطار تورونتو بيرسون", nameEn: "Toronto Pearson International Airport", cityAr: "تورونتو", cityEn: "Toronto", countryAr: "كندا", countryEn: "Canada" },
  { iata: "YVR", nameAr: "مطار فانكوفر الدولي", nameEn: "Vancouver International Airport", cityAr: "فانكوفر", cityEn: "Vancouver", countryAr: "كندا", countryEn: "Canada" },
  { iata: "MEX", nameAr: "مطار مكسيكو سيتي الدولي", nameEn: "Mexico City International Airport", cityAr: "مكسيكو سيتي", cityEn: "Mexico City", countryAr: "المكسيك", countryEn: "Mexico" },
  { iata: "CUN", nameAr: "مطار كانكون الدولي", nameEn: "Cancún International Airport", cityAr: "كانكون", cityEn: "Cancún", countryAr: "المكسيك", countryEn: "Mexico" },
  { iata: "GRU", nameAr: "مطار ساو باولو غوارولوس", nameEn: "São Paulo–Guarulhos Airport", cityAr: "ساو باولو", cityEn: "São Paulo", countryAr: "البرازيل", countryEn: "Brazil" },
  { iata: "GIG", nameAr: "مطار ريو دي جانيرو الدولي", nameEn: "Rio de Janeiro–Galeão Airport", cityAr: "ريو دي جانيرو", cityEn: "Rio de Janeiro", countryAr: "البرازيل", countryEn: "Brazil" },
  { iata: "EZE", nameAr: "مطار بوينس آيرس إيزيزا", nameEn: "Ministro Pistarini Airport", cityAr: "بوينس آيرس", cityEn: "Buenos Aires", countryAr: "الأرجنتين", countryEn: "Argentina" },
  { iata: "SCL", nameAr: "مطار سانتياغو الدولي", nameEn: "Santiago International Airport", cityAr: "سانتياغو", cityEn: "Santiago", countryAr: "تشيلي", countryEn: "Chile" },
  { iata: "BOG", nameAr: "مطار بوغوتا الدولي", nameEn: "El Dorado International Airport", cityAr: "بوغوتا", cityEn: "Bogotá", countryAr: "كولومبيا", countryEn: "Colombia" },
  { iata: "LIM", nameAr: "مطار ليما خورخي تشافيز", nameEn: "Jorge Chávez International Airport", cityAr: "ليما", cityEn: "Lima", countryAr: "بيرو", countryEn: "Peru" },

  // Africa (Sub-Saharan)
  { iata: "JNB", nameAr: "مطار جوهانسبرغ أو.آر.تامبو", nameEn: "O. R. Tambo International Airport", cityAr: "جوهانسبرغ", cityEn: "Johannesburg", countryAr: "جنوب أفريقيا", countryEn: "South Africa" },
  { iata: "CPT", nameAr: "مطار كيب تاون الدولي", nameEn: "Cape Town International Airport", cityAr: "كيب تاون", cityEn: "Cape Town", countryAr: "جنوب أفريقيا", countryEn: "South Africa" },
  { iata: "NBO", nameAr: "مطار جومو كينياتا الدولي", nameEn: "Jomo Kenyatta International Airport", cityAr: "نيروبي", cityEn: "Nairobi", countryAr: "كينيا", countryEn: "Kenya" },
  { iata: "ADD", nameAr: "مطار بولي الدولي", nameEn: "Bole International Airport", cityAr: "أديس أبابا", cityEn: "Addis Ababa", countryAr: "إثيوبيا", countryEn: "Ethiopia" },
  { iata: "LOS", nameAr: "مطار موريتالا محمد الدولي", nameEn: "Murtala Muhammed International Airport", cityAr: "لاغوس", cityEn: "Lagos", countryAr: "نيجيريا", countryEn: "Nigeria" },
  { iata: "ACC", nameAr: "مطار كوتوكا الدولي", nameEn: "Kotoka International Airport", cityAr: "أكرا", cityEn: "Accra", countryAr: "غانا", countryEn: "Ghana" },
  { iata: "DAR", nameAr: "مطار جوليوس نيريري الدولي", nameEn: "Julius Nyerere International Airport", cityAr: "دار السلام", cityEn: "Dar es Salaam", countryAr: "تنزانيا", countryEn: "Tanzania" },
  { iata: "ZNZ", nameAr: "مطار زنجبار الدولي", nameEn: "Zanzibar International Airport", cityAr: "زنجبار", cityEn: "Zanzibar", countryAr: "تنزانيا", countryEn: "Tanzania" },
  { iata: "MRU", nameAr: "مطار موريشيوس الدولي", nameEn: "Sir Seewoosagur Ramgoolam Airport", cityAr: "بورت لويس", cityEn: "Port Louis", countryAr: "موريشيوس", countryEn: "Mauritius" },
  { iata: "SEZ", nameAr: "مطار سيشل الدولي", nameEn: "Seychelles International Airport", cityAr: "فيكتوريا", cityEn: "Victoria", countryAr: "سيشل", countryEn: "Seychelles" },
  // Added with the country expansion (OurAirports, public domain)
  { iata: "TIV", nameAr: "مطار تيفات", nameEn: "Tivat Airport", cityAr: "تيفات", cityEn: "Tivat", countryAr: "الجبل الأسود", countryEn: "Montenegro" },
  { iata: "LED", nameAr: "مطار سانت بطرسبرغ", nameEn: "Pulkovo Airport", cityAr: "سانت بطرسبرغ", cityEn: "Saint Petersburg", countryAr: "روسيا", countryEn: "Russia" },
  { iata: "KZN", nameAr: "مطار قازان الدولي", nameEn: "Kazan International Airport", cityAr: "قازان", cityEn: "Kazan", countryAr: "روسيا", countryEn: "Russia" },
  { iata: "AER", nameAr: "مطار سوتشي الدولي", nameEn: "Sochi International Airport", cityAr: "سوتشي", cityEn: "Sochi", countryAr: "روسيا", countryEn: "Russia" },
  { iata: "SJJ", nameAr: "مطار سراييفو الدولي", nameEn: "Sarajevo International Airport", cityAr: "سراييفو", cityEn: "Sarajevo", countryAr: "البوسنة والهرسك", countryEn: "Bosnia and Herzegovina" },
  { iata: "OMO", nameAr: "مطار موستار الدولي", nameEn: "Mostar International Airport", cityAr: "موستار", cityEn: "Mostar", countryAr: "البوسنة والهرسك", countryEn: "Bosnia and Herzegovina" },
  { iata: "TIA", nameAr: "مطار تيرانا الدولي", nameEn: "Tirana International Airport Mother Teresa", cityAr: "تيرانا", cityEn: "Tirana", countryAr: "ألبانيا", countryEn: "Albania" },
  { iata: "CFU", nameAr: "مطار كورفو الدولي", nameEn: "Corfu Ioannis Kapodistrias International Airport", cityAr: "كورفو", cityEn: "Corfu", countryAr: "اليونان", countryEn: "Greece" },
  { iata: "TGD", nameAr: "مطار بودغوريتسا", nameEn: "Podgorica Airport / Podgorica Golubovci Airbase", cityAr: "بودغوريتسا", cityEn: "Podgorica", countryAr: "الجبل الأسود", countryEn: "Montenegro" },
  { iata: "BEG", nameAr: "مطار بلغراد", nameEn: "Belgrade Nikola Tesla Airport", cityAr: "بلغراد", cityEn: "Belgrade", countryAr: "صربيا", countryEn: "Serbia" },
  { iata: "ZAG", nameAr: "مطار زغرب الدولي", nameEn: "Zagreb Franjo Tuđman International Airport", cityAr: "زغرب", cityEn: "Zagreb", countryAr: "كرواتيا", countryEn: "Croatia" },
  { iata: "SPU", nameAr: "مطار سبليت", nameEn: "Split Saint Jerome Airport", cityAr: "سبليت", cityEn: "Split", countryAr: "كرواتيا", countryEn: "Croatia" },
  { iata: "KLV", nameAr: "مطار كارلوفي فاري", nameEn: "Karlovy Vary Airport", cityAr: "كارلوفي فاري", cityEn: "Karlovy Vary", countryAr: "التشيك", countryEn: "Czechia" },
  { iata: "KRK", nameAr: "مطار كراكوف الدولي", nameEn: "Kraków John Paul II International Airport", cityAr: "كراكوف", cityEn: "Kraków", countryAr: "بولندا", countryEn: "Poland" },
  { iata: "TAT", nameAr: "مطار بوبراد تاترا", nameEn: "Poprad-Tatry Airport", cityAr: "بوبراد", cityEn: "Poprad", countryAr: "سلوفاكيا", countryEn: "Slovakia" },
  { iata: "SNN", nameAr: "مطار شانون", nameEn: "Shannon Airport", cityAr: "شانون", cityEn: "Shannon", countryAr: "أيرلندا", countryEn: "Ireland" },
  { iata: "OST", nameAr: "مطار أوستند-بروج الدولي", nameEn: "Ostend-Bruges International Airport", cityAr: "أوستند", cityEn: "Ostend", countryAr: "بلجيكا", countryEn: "Belgium" },
  { iata: "BGO", nameAr: "مطار بيرغن", nameEn: "Bergen Airport, Flesland", cityAr: "بيرغن", cityEn: "Bergen", countryAr: "النرويج", countryEn: "Norway" },
  { iata: "TOS", nameAr: "مطار ترومسو", nameEn: "Tromsø Airport", cityAr: "ترومسو", cityEn: "Tromsø", countryAr: "النرويج", countryEn: "Norway" },
  { iata: "RVN", nameAr: "مطار روفانيمي", nameEn: "Rovaniemi Airport", cityAr: "روفانيمي", cityEn: "Rovaniemi", countryAr: "فنلندا", countryEn: "Finland" },
  { iata: "LJU", nameAr: "مطار ليوبليانا", nameEn: "Ljubljana Jože Pučnik Airport", cityAr: "ليوبليانا", cityEn: "Ljubljana", countryAr: "سلوفينيا", countryEn: "Slovenia" },
  { iata: "LCA", nameAr: "مطار لارنكا الدولي", nameEn: "Larnaca International Airport", cityAr: "لارنكا", cityEn: "Larnaca", countryAr: "قبرص", countryEn: "Cyprus" },
  { iata: "PFO", nameAr: "مطار بافوس الدولي", nameEn: "Paphos International Airport", cityAr: "بافوس", cityEn: "Paphos", countryAr: "قبرص", countryEn: "Cyprus" },
  { iata: "MLA", nameAr: "مطار مالطا الدولي", nameEn: "Malta International Airport", cityAr: "فاليتا", cityEn: "Valletta", countryAr: "مالطا", countryEn: "Malta" },
  { iata: "GHV", nameAr: "مطار براشوف الدولي", nameEn: "Brașov-Ghimbav International Airport", cityAr: "براشوف", cityEn: "Brașov", countryAr: "رومانيا", countryEn: "Romania" },
  { iata: "ALA", nameAr: "مطار ألماتي الدولي", nameEn: "Almaty International Airport", cityAr: "ألماتي", cityEn: "Almaty", countryAr: "كازاخستان", countryEn: "Kazakhstan" },
  { iata: "NQZ", nameAr: "مطار أستانا الدولي", nameEn: "Nursultan Nazarbayev International Airport", cityAr: "أستانا", cityEn: "Astana", countryAr: "كازاخستان", countryEn: "Kazakhstan" },
  { iata: "TAS", nameAr: "مطار طشقند الدولي", nameEn: "Tashkent International Airport", cityAr: "طشقند", cityEn: "Tashkent", countryAr: "أوزبكستان", countryEn: "Uzbekistan" },
  { iata: "SKD", nameAr: "مطار سمرقند الدولي", nameEn: "Samarkand International Airport", cityAr: "سمرقند", cityEn: "Samarkand", countryAr: "أوزبكستان", countryEn: "Uzbekistan" },
  { iata: "BHK", nameAr: "مطار بخارى الدولي", nameEn: "Bukhara International Airport", cityAr: "بخارى", cityEn: "Bukhara", countryAr: "أوزبكستان", countryEn: "Uzbekistan" },
  { iata: "BSZ", nameAr: "مطار بشكيك الدولي", nameEn: "Manas International Airport", cityAr: "بشكيك", cityEn: "Bishkek", countryAr: "قيرغيزستان", countryEn: "Kyrgyzstan" },
  { iata: "IKG", nameAr: "مطار كاراكول الدولي", nameEn: "Karakol International Airport", cityAr: "كاراكول", cityEn: "Karakol", countryAr: "قيرغيزستان", countryEn: "Kyrgyzstan" },
  { iata: "PHH", nameAr: "مطار بوكهارا الدولي", nameEn: "Pokhara International Airport", cityAr: "بوكهارا", cityEn: "Pokhara", countryAr: "نيبال", countryEn: "Nepal" },
  { iata: "KLO", nameAr: "مطار كاليبو الدولي", nameEn: "Kalibo International Airport", cityAr: "كاليبو", cityEn: "Kalibo", countryAr: "الفلبين", countryEn: "Philippines" },
  { iata: "SAI", nameAr: "مطار سييم ريب الدولي", nameEn: "Siem Reap-Angkor International Airport", cityAr: "سييم ريب", cityEn: "Siem Reap", countryAr: "كمبوديا", countryEn: "Cambodia" },
  { iata: "KTI", nameAr: "مطار بنوم بنه الدولي", nameEn: "Techo International Airport", cityAr: "بنوم بنه", cityEn: "Phnom Penh", countryAr: "كمبوديا", countryEn: "Cambodia" },
  { iata: "JRO", nameAr: "مطار كليمنجارو الدولي", nameEn: "Kilimanjaro International Airport", cityAr: "أروشا", cityEn: "Arusha", countryAr: "تنزانيا", countryEn: "Tanzania" },
  { iata: "YUL", nameAr: "مطار مونتريال الدولي", nameEn: "Montreal / Pierre Elliott Trudeau International Airport", cityAr: "مونتريال", cityEn: "Montreal", countryAr: "كندا", countryEn: "Canada" },
  { iata: "YYC", nameAr: "مطار كالغاري الدولي", nameEn: "Calgary International Airport", cityAr: "كالغاري", cityEn: "Calgary", countryAr: "كندا", countryEn: "Canada" },
  // Coverage batch 2 gateways (owner's list, confirmed in OurAirports)
  { iata: "BJV", nameAr: "مطار بودروم الدولي", nameEn: "Milas Bodrum International Airport", cityAr: "بودروم", cityEn: "Bodrum", countryAr: "تركيا", countryEn: "Turkey" },
  { iata: "KUT", nameAr: "مطار كوتايسي الدولي", nameEn: "David the Builder Kutaisi International Airport", cityAr: "كوتايسي", cityEn: "Kutaisi", countryAr: "جورجيا", countryEn: "Georgia" },
  { iata: "OSS", nameAr: "مطار أوش الدولي", nameEn: "Osh International Airport", cityAr: "أوش", cityEn: "Osh", countryAr: "قيرغيزستان", countryEn: "Kyrgyzstan" },
  { iata: "TFU", nameAr: "مطار تشنغدو الدولي", nameEn: "Chengdu Tianfu International Airport", cityAr: "تشنغدو", cityEn: "Chengdu", countryAr: "الصين", countryEn: "China" },
  { iata: "FUK", nameAr: "مطار فوكوكا", nameEn: "Fukuoka Airport", cityAr: "فوكوكا", cityEn: "Fukuoka", countryAr: "اليابان", countryEn: "Japan" },
  { iata: "OKA", nameAr: "مطار أوكيناوا الدولي", nameEn: "Naha International Airport", cityAr: "أوكيناوا", cityEn: "Okinawa", countryAr: "اليابان", countryEn: "Japan" },
  { iata: "MFM", nameAr: "مطار ماكاو الدولي", nameEn: "Macau International Airport", cityAr: "ماكاو", cityEn: "Macau", countryAr: "ماكاو", countryEn: "Macau" },
  { iata: "KBV", nameAr: "مطار كرابي الدولي", nameEn: "Krabi International Airport", cityAr: "كرابي", cityEn: "Krabi", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "BKI", nameAr: "مطار كوتا كينابالو الدولي", nameEn: "Kota Kinabalu International Airport", cityAr: "كوتا كينابالو", cityEn: "Kota Kinabalu", countryAr: "ماليزيا", countryEn: "Malaysia" },
  { iata: "LOP", nameAr: "مطار لومبوك الدولي", nameEn: "Lombok International Airport", cityAr: "لومبوك", cityEn: "Lombok", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "LBJ", nameAr: "مطار لابوان باجو", nameEn: "Komodo Airport", cityAr: "لابوان باجو", cityEn: "Labuan Bajo", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "CXR", nameAr: "مطار نها ترانغ الدولي", nameEn: "Cam Ranh International Airport / Cam Ranh Air Base", cityAr: "نها ترانغ", cityEn: "Nha Trang", countryAr: "فيتنام", countryEn: "Vietnam" },
  { iata: "PQC", nameAr: "مطار فو كوك الدولي", nameEn: "Phú Quốc International Airport", cityAr: "فو كوك", cityEn: "Phu Quoc", countryAr: "فيتنام", countryEn: "Vietnam" },
  { iata: "PPS", nameAr: "مطار بويرتو برنسيسا الدولي", nameEn: "Puerto Princesa International Airport / PAF Antonio Bautista Air Base", cityAr: "بويرتو برنسيسا", cityEn: "Puerto Princesa", countryAr: "الفلبين", countryEn: "Philippines" },
  { iata: "LPQ", nameAr: "مطار لوانغ برابانغ الدولي", nameEn: "Luang Phabang International Airport", cityAr: "لوانغ برابانغ", cityEn: "Luang Prabang", countryAr: "لاوس", countryEn: "Laos" },
  { iata: "BWN", nameAr: "مطار بندر سري بيغاوان الدولي", nameEn: "Brunei International Airport", cityAr: "بندر سري بيغاوان", cityEn: "Bandar Seri Begawan", countryAr: "بروناي", countryEn: "Brunei" },
  { iata: "BOD", nameAr: "مطار بوردو", nameEn: "Bordeaux–Mérignac Airport", cityAr: "بوردو", cityEn: "Bordeaux", countryAr: "فرنسا", countryEn: "France" },
  { iata: "PSA", nameAr: "مطار بيزا الدولي", nameEn: "Pisa International Airport", cityAr: "بيزا", cityEn: "Pisa", countryAr: "إيطاليا", countryEn: "Italy" },
  { iata: "BLQ", nameAr: "مطار بولونيا", nameEn: "Bologna Guglielmo Marconi Airport", cityAr: "بولونيا", cityEn: "Bologna", countryAr: "إيطاليا", countryEn: "Italy" },
  { iata: "PMO", nameAr: "مطار باليرمو", nameEn: "Falcone–Borsellino Airport", cityAr: "باليرمو", cityEn: "Palermo", countryAr: "إيطاليا", countryEn: "Italy" },
  { iata: "IBZ", nameAr: "مطار إيبيزا", nameEn: "Ibiza Airport", cityAr: "إيبيزا", cityEn: "Ibiza", countryAr: "إسبانيا", countryEn: "Spain" },
  { iata: "PMI", nameAr: "مطار بالما دي مايوركا", nameEn: "Palma de Mallorca Airport", cityAr: "بالما دي مايوركا", cityEn: "Palma de Mallorca", countryAr: "إسبانيا", countryEn: "Spain" },
  { iata: "FAO", nameAr: "مطار فارو الدولي", nameEn: "Faro - Gago Coutinho International Airport", cityAr: "فارو", cityEn: "Faro", countryAr: "البرتغال", countryEn: "Portugal" },
  { iata: "GLA", nameAr: "مطار غلاسكو", nameEn: "Glasgow Airport", cityAr: "غلاسكو", cityEn: "Glasgow", countryAr: "بريطانيا", countryEn: "United Kingdom" },
  { iata: "BFS", nameAr: "مطار بلفاست الدولي", nameEn: "Belfast International Airport", cityAr: "بلفاست", cityEn: "Belfast", countryAr: "بريطانيا", countryEn: "United Kingdom" },
  { iata: "ORK", nameAr: "مطار كورك الدولي", nameEn: "Cork International Airport", cityAr: "كورك", cityEn: "Cork", countryAr: "أيرلندا", countryEn: "Ireland" },
  { iata: "DUS", nameAr: "مطار دوسلدورف", nameEn: "Düsseldorf Airport", cityAr: "دوسلدورف", cityEn: "Düsseldorf", countryAr: "ألمانيا", countryEn: "Germany" },
  { iata: "CGN", nameAr: "مطار كولونيا", nameEn: "Cologne Bonn Airport", cityAr: "كولونيا", cityEn: "Cologne", countryAr: "ألمانيا", countryEn: "Germany" },
  { iata: "BRQ", nameAr: "مطار برنو", nameEn: "Brno-Tuřany Airport", cityAr: "برنو", cityEn: "Brno", countryAr: "التشيك", countryEn: "Czechia" },
  { iata: "GDN", nameAr: "مطار غدانسك", nameEn: "Gdańsk Lech Wałęsa Airport", cityAr: "غدانسك", cityEn: "Gdańsk", countryAr: "بولندا", countryEn: "Poland" },
  { iata: "BTS", nameAr: "مطار براتيسلافا", nameEn: "M. R. Štefánik Airport", cityAr: "براتيسلافا", cityEn: "Bratislava", countryAr: "سلوفاكيا", countryEn: "Slovakia" },
  { iata: "HER", nameAr: "مطار هيراكليون (كريت) الدولي", nameEn: "Heraklion International Nikos Kazantzakis Airport", cityAr: "هيراكليون (كريت)", cityEn: "Heraklion (Crete)", countryAr: "اليونان", countryEn: "Greece" },
  { iata: "RHO", nameAr: "مطار رودس الدولي", nameEn: "Rhodes International Airport Diagoras", cityAr: "رودس", cityEn: "Rhodes", countryAr: "اليونان", countryEn: "Greece" },
  { iata: "GOT", nameAr: "مطار غوتنبرغ", nameEn: "Göteborg Landvetter Airport", cityAr: "غوتنبرغ", cityEn: "Gothenburg", countryAr: "السويد", countryEn: "Sweden" },
  { iata: "RIX", nameAr: "مطار ريغا الدولي", nameEn: "Riga International Airport", cityAr: "ريغا", cityEn: "Riga", countryAr: "لاتفيا", countryEn: "Latvia" },
  { iata: "LUX", nameAr: "مطار لوكسمبورغ الدولي", nameEn: "Luxembourg-Findel International Airport", cityAr: "لوكسمبورغ", cityEn: "Luxembourg", countryAr: "لوكسمبورغ", countryEn: "Luxembourg" },
  { iata: "SPX", nameAr: "مطار الجيزة الدولي", nameEn: "Sphinx International Airport", cityAr: "الجيزة", cityEn: "Giza", countryAr: "مصر", countryEn: "Egypt" },
  { iata: "AGA", nameAr: "مطار أغادير", nameEn: "Al Massira Airport", cityAr: "أغادير", cityEn: "Agadir", countryAr: "المغرب", countryEn: "Morocco" },
  { iata: "EBB", nameAr: "مطار عنتيبي الدولي", nameEn: "Entebbe International Airport", cityAr: "عنتيبي", cityEn: "Entebbe", countryAr: "أوغندا", countryEn: "Uganda" },
  { iata: "KGL", nameAr: "مطار كيغالي الدولي", nameEn: "Kigali International Airport", cityAr: "كيغالي", cityEn: "Kigali", countryAr: "رواندا", countryEn: "Rwanda" },
  { iata: "DSS", nameAr: "مطار داكار الدولي", nameEn: "Blaise Diagne International Airport", cityAr: "داكار", cityEn: "Dakar", countryAr: "السنغال", countryEn: "Senegal" },
  { iata: "GBE", nameAr: "مطار غابورون الدولي", nameEn: "Sir Seretse Khama International Airport", cityAr: "غابورون", cityEn: "Gaborone", countryAr: "بوتسوانا", countryEn: "Botswana" },
  { iata: "LVI", nameAr: "مطار ليفينغستون الدولي", nameEn: "Harry Mwanga Nkumbula International Airport", cityAr: "ليفينغستون", cityEn: "Livingstone", countryAr: "زامبيا", countryEn: "Zambia" },
  { iata: "MPM", nameAr: "مطار مابوتو", nameEn: "Maputo Airport", cityAr: "مابوتو", cityEn: "Maputo", countryAr: "موزمبيق", countryEn: "Mozambique" },
  { iata: "MCO", nameAr: "مطار أورلاندو الدولي", nameEn: "Orlando International Airport", cityAr: "أورلاندو", cityEn: "Orlando", countryAr: "الولايات المتحدة", countryEn: "United States" },
  { iata: "HNL", nameAr: "مطار هونولولو الدولي", nameEn: "Daniel K. Inouye International Airport", cityAr: "هونولولو", cityEn: "Honolulu", countryAr: "الولايات المتحدة", countryEn: "United States" },
  { iata: "YQB", nameAr: "مطار كيبيك الدولي", nameEn: "Quebec Jean Lesage International Airport", cityAr: "كيبيك", cityEn: "Quebec City", countryAr: "كندا", countryEn: "Canada" },
  { iata: "YOW", nameAr: "مطار أوتاوا الدولي", nameEn: "Ottawa Macdonald-Cartier International Airport", cityAr: "أوتاوا", cityEn: "Ottawa", countryAr: "كندا", countryEn: "Canada" },
  { iata: "PVR", nameAr: "مطار بويرتو فالارتا الدولي", nameEn: "Puerto Vallarta International Airport", cityAr: "بويرتو فالارتا", cityEn: "Puerto Vallarta", countryAr: "المكسيك", countryEn: "Mexico" },
  { iata: "PUJ", nameAr: "مطار بونتا كانا الدولي", nameEn: "Punta Cana International Airport", cityAr: "بونتا كانا", cityEn: "Punta Cana", countryAr: "جمهورية الدومينيكان", countryEn: "Dominican Republic" },
  { iata: "MBJ", nameAr: "مطار مونتيغو باي الدولي", nameEn: "Sangster International Airport", cityAr: "مونتيغو باي", cityEn: "Montego Bay", countryAr: "جامايكا", countryEn: "Jamaica" },
  { iata: "KIN", nameAr: "مطار كينغستون الدولي", nameEn: "Norman Manley International Airport", cityAr: "كينغستون", cityEn: "Kingston", countryAr: "جامايكا", countryEn: "Jamaica" },
  { iata: "SAL", nameAr: "مطار سان سلفادور الدولي", nameEn: "El Salvador International Airport Saint Óscar Arnulfo Romero y Galdámez", cityAr: "سان سلفادور", cityEn: "San Salvador", countryAr: "السلفادور", countryEn: "El Salvador" },
  { iata: "BZE", nameAr: "مطار مدينة بليز الدولي", nameEn: "Philip S. W. Goldson International Airport", cityAr: "مدينة بليز", cityEn: "Belize City", countryAr: "بليز", countryEn: "Belize" },
  { iata: "NAS", nameAr: "مطار ناساو الدولي", nameEn: "Lynden Pindling International Airport", cityAr: "ناساو", cityEn: "Nassau", countryAr: "باهاماس", countryEn: "Bahamas" },
  { iata: "IGU", nameAr: "مطار فوز دو إيغواسو الدولي", nameEn: "Cataratas International Airport", cityAr: "فوز دو إيغواسو", cityEn: "Foz do Iguaçu", countryAr: "البرازيل", countryEn: "Brazil" },
  { iata: "FLN", nameAr: "مطار فلوريانوبوليس الدولي", nameEn: "Hercílio Luz International Airport", cityAr: "فلوريانوبوليس", cityEn: "Florianópolis", countryAr: "البرازيل", countryEn: "Brazil" },
  { iata: "MDZ", nameAr: "مطار مندوزا الدولي", nameEn: "Governor Francisco Gabrielli International Airport", cityAr: "مندوزا", cityEn: "Mendoza", countryAr: "الأرجنتين", countryEn: "Argentina" },
  { iata: "BRC", nameAr: "مطار باريلوتشي الدولي", nameEn: "Teniente Luis Candelaria International Airport", cityAr: "باريلوتشي", cityEn: "Bariloche", countryAr: "الأرجنتين", countryEn: "Argentina" },
  { iata: "FTE", nameAr: "مطار إل كالافاتي الدولي", nameEn: "El Calafate - Commander Armando Tola International Airport", cityAr: "إل كالافاتي", cityEn: "El Calafate", countryAr: "الأرجنتين", countryEn: "Argentina" },
  { iata: "IPC", nameAr: "مطار جزيرة القيامة الدولي", nameEn: "Mataveri International Airport", cityAr: "جزيرة القيامة", cityEn: "Easter Island", countryAr: "تشيلي", countryEn: "Chile" },
  { iata: "AQP", nameAr: "مطار أريكيبا الدولي", nameEn: "Rodríguez Ballón International Airport", cityAr: "أريكيبا", cityEn: "Arequipa", countryAr: "بيرو", countryEn: "Peru" },
  { iata: "MDE", nameAr: "مطار ميديلين الدولي", nameEn: "Jose Maria Córdova International Airport", cityAr: "ميديلين", cityEn: "Medellín", countryAr: "كولومبيا", countryEn: "Colombia" },
  { iata: "CTG", nameAr: "مطار قرطاجنة الدولي", nameEn: "Rafael Nuñez International Airport", cityAr: "قرطاجنة", cityEn: "Cartagena", countryAr: "كولومبيا", countryEn: "Colombia" },
  { iata: "UIO", nameAr: "مطار كيتو الدولي", nameEn: "Mariscal Sucre International Airport", cityAr: "كيتو", cityEn: "Quito", countryAr: "الإكوادور", countryEn: "Ecuador" },
  { iata: "GYE", nameAr: "مطار غواياكيل الدولي", nameEn: "José Joaquín de Olmedo International Airport", cityAr: "غواياكيل", cityEn: "Guayaquil", countryAr: "الإكوادور", countryEn: "Ecuador" },
  { iata: "GPS", nameAr: "مطار غالاباغوس", nameEn: "Seymour Galapagos Ecological Airport", cityAr: "غالاباغوس", cityEn: "Galápagos", countryAr: "الإكوادور", countryEn: "Ecuador" },
  { iata: "MVD", nameAr: "مطار مونتيفيديو الدولي", nameEn: "Carrasco General Cesáreo L. Berisso International Airport", cityAr: "مونتيفيديو", cityEn: "Montevideo", countryAr: "الأوروغواي", countryEn: "Uruguay" },
  { iata: "PDP", nameAr: "مطار بونتا دل إستي الدولي", nameEn: "Capitan Corbeta CA Curbelo International Airport", cityAr: "بونتا دل إستي", cityEn: "Punta del Este", countryAr: "الأوروغواي", countryEn: "Uruguay" },
  { iata: "LPB", nameAr: "مطار لاباز الدولي", nameEn: "El Alto International Airport", cityAr: "لاباز", cityEn: "La Paz", countryAr: "بوليفيا", countryEn: "Bolivia" },
  { iata: "VVI", nameAr: "مطار سانتا كروز الدولي", nameEn: "Viru Viru International Airport", cityAr: "سانتا كروز", cityEn: "Santa Cruz de la Sierra", countryAr: "بوليفيا", countryEn: "Bolivia" },
  { iata: "PER", nameAr: "مطار بيرث الدولي", nameEn: "Perth International Airport", cityAr: "بيرث", cityEn: "Perth", countryAr: "أستراليا", countryEn: "Australia" },
  { iata: "ADL", nameAr: "مطار أديلايد الدولي", nameEn: "Adelaide International Airport", cityAr: "أديلايد", cityEn: "Adelaide", countryAr: "أستراليا", countryEn: "Australia" },
  { iata: "CNS", nameAr: "مطار كيرنز الدولي", nameEn: "Cairns International Airport", cityAr: "كيرنز", cityEn: "Cairns", countryAr: "أستراليا", countryEn: "Australia" },
  { iata: "CHC", nameAr: "مطار كرايستشيرش الدولي", nameEn: "Christchurch International Airport", cityAr: "كرايستشيرش", cityEn: "Christchurch", countryAr: "نيوزيلندا", countryEn: "New Zealand" },
  { iata: "ZQN", nameAr: "مطار كوينزتاون", nameEn: "Queenstown Airport", cityAr: "كوينزتاون", cityEn: "Queenstown", countryAr: "نيوزيلندا", countryEn: "New Zealand" },
  { iata: "NAN", nameAr: "مطار نادي الدولي", nameEn: "Nadi International Airport", cityAr: "نادي", cityEn: "Nadi", countryAr: "فيجي", countryEn: "Fiji" },
  { iata: "HIR", nameAr: "مطار هونيارا الدولي", nameEn: "Honiara International Airport", cityAr: "هونيارا", cityEn: "Honiara", countryAr: "جزر سليمان", countryEn: "Solomon Islands" },
  // Coverage batch 2 gateways (owner's list, confirmed in OurAirports)
  { iata: "SZX", nameAr: "مطار شينزن الدولي", nameEn: "Shenzhen Bao'an International Airport", cityAr: "شينزن", cityEn: "Shenzhen", countryAr: "الصين", countryEn: "China" },
  { iata: "CTS", nameAr: "مطار سابورو", nameEn: "New Chitose Airport", cityAr: "سابورو", cityEn: "Sapporo", countryAr: "اليابان", countryEn: "Japan" },
  { iata: "VTE", nameAr: "مطار فينتيان الدولي", nameEn: "Wattay International Airport", cityAr: "فينتيان", cityEn: "Vientiane", countryAr: "لاوس", countryEn: "Laos" },
  { iata: "SXB", nameAr: "مطار ستراسبورغ", nameEn: "Strasbourg Airport", cityAr: "ستراسبورغ", cityEn: "Strasbourg", countryAr: "فرنسا", countryEn: "France" },
  { iata: "VLC", nameAr: "مطار فالنسيا", nameEn: "Valencia Airport", cityAr: "فالنسيا", cityEn: "Valencia", countryAr: "إسبانيا", countryEn: "Spain" },
  { iata: "BHX", nameAr: "مطار برمنغهام", nameEn: "Birmingham Airport", cityAr: "برمنغهام", cityEn: "Birmingham", countryAr: "بريطانيا", countryEn: "United Kingdom" },
  { iata: "TLL", nameAr: "مطار تالين", nameEn: "Lennart Meri Tallinn Airport", cityAr: "تالين", cityEn: "Tallinn", countryAr: "إستونيا", countryEn: "Estonia" },
  { iata: "VNO", nameAr: "مطار فيلنيوس الدولي", nameEn: "Vilnius International Airport", cityAr: "فيلنيوس", cityEn: "Vilnius", countryAr: "ليتوانيا", countryEn: "Lithuania" },
  { iata: "VAR", nameAr: "مطار فارنا", nameEn: "Varna Airport", cityAr: "فارنا", cityEn: "Varna", countryAr: "بلغاريا", countryEn: "Bulgaria" },
  { iata: "WDH", nameAr: "مطار ويندهوك الدولي", nameEn: "Hosea Kutako International Airport", cityAr: "ويندهوك", cityEn: "Windhoek", countryAr: "ناميبيا", countryEn: "Namibia" },
  { iata: "VFA", nameAr: "مطار شلالات فيكتوريا الدولي", nameEn: "Victoria Falls International Airport", cityAr: "شلالات فيكتوريا", cityEn: "Victoria Falls", countryAr: "زيمبابوي", countryEn: "Zimbabwe" },
  { iata: "SJD", nameAr: "مطار لوس كابوس الدولي", nameEn: "Los Cabos International Airport", cityAr: "لوس كابوس", cityEn: "Los Cabos", countryAr: "المكسيك", countryEn: "Mexico" },
  { iata: "SDQ", nameAr: "مطار سانتو دومينغو الدولي", nameEn: "Las Américas International Airport", cityAr: "سانتو دومينغو", cityEn: "Santo Domingo", countryAr: "جمهورية الدومينيكان", countryEn: "Dominican Republic" },
  { iata: "PUQ", nameAr: "مطار بونتا أريناس الدولي", nameEn: "President Carlos Ibáñez International Airport", cityAr: "بونتا أريناس", cityEn: "Punta Arenas", countryAr: "تشيلي", countryEn: "Chile" },
  { iata: "WLG", nameAr: "مطار ويلينغتون الدولي", nameEn: "Wellington International Airport", cityAr: "ويلينغتون", cityEn: "Wellington", countryAr: "نيوزيلندا", countryEn: "New Zealand" },
  { iata: "SUV", nameAr: "مطار سوفا الدولي", nameEn: "Nausori International Airport", cityAr: "سوفا", cityEn: "Suva", countryAr: "فيجي", countryEn: "Fiji" },
  // Coverage batch 2 gateways (owner's list, confirmed in OurAirports)
  { iata: "SKP", nameAr: "مطار سكوبيه الدولي", nameEn: "Skopje International Airport", cityAr: "سكوبيه", cityEn: "Skopje", countryAr: "مقدونيا الشمالية", countryEn: "North Macedonia" },
  { iata: "RMI", nameAr: "مطار سان مارينو الدولي", nameEn: "Federico Fellini International Airport", cityAr: "سان مارينو", cityEn: "San Marino", countryAr: "سان مارينو", countryEn: "San Marino" },
  { iata: "ORN", nameAr: "مطار وهران الدولي", nameEn: "Oran Es-Sénia (Ahmed Ben Bella) International Airport", cityAr: "وهران", cityEn: "Oran", countryAr: "الجزائر", countryEn: "Algeria" },
  { iata: "SID", nameAr: "مطار سال الدولي", nameEn: "Amílcar Cabral International Airport", cityAr: "سال", cityEn: "Sal", countryAr: "الرأس الأخضر", countryEn: "Cabo Verde" },
  { iata: "HAV", nameAr: "مطار هافانا الدولي", nameEn: "José Martí International Airport", cityAr: "هافانا", cityEn: "Havana", countryAr: "كوبا", countryEn: "Cuba" },
  { iata: "VRA", nameAr: "مطار فاراديرو الدولي", nameEn: "Juan Gualberto Gomez International Airport", cityAr: "فاراديرو", cityEn: "Varadero", countryAr: "كوبا", countryEn: "Cuba" },
  { iata: "SJO", nameAr: "مطار سان خوسيه الدولي", nameEn: "Juan Santamaría International Airport", cityAr: "سان خوسيه", cityEn: "San José", countryAr: "كوستاريكا", countryEn: "Costa Rica" },
  { iata: "LIR", nameAr: "مطار ليبيريا الدولي", nameEn: "Daniel Oduber Quirós International Airport", cityAr: "ليبيريا", cityEn: "Liberia", countryAr: "كوستاريكا", countryEn: "Costa Rica" },
  { iata: "PTY", nameAr: "مطار مدينة بنما الدولي", nameEn: "Tocumen International Airport", cityAr: "مدينة بنما", cityEn: "Panama City", countryAr: "بنما", countryEn: "Panama" },
  { iata: "GUA", nameAr: "مطار مدينة غواتيمالا الدولي", nameEn: "La Aurora International Airport", cityAr: "مدينة غواتيمالا", cityEn: "Guatemala City", countryAr: "غواتيمالا", countryEn: "Guatemala" },
  { iata: "RTB", nameAr: "مطار رواتان الدولي", nameEn: "Juan Manuel Gálvez International Airport", cityAr: "رواتان", cityEn: "Roatán", countryAr: "هندوراس", countryEn: "Honduras" },
  { iata: "BGI", nameAr: "مطار بريدجتاون الدولي", nameEn: "Grantley Adams International Airport", cityAr: "بريدجتاون", cityEn: "Bridgetown", countryAr: "باربادوس", countryEn: "Barbados" },
  { iata: "POS", nameAr: "مطار بورت أوف سبين الدولي", nameEn: "Piarco International Airport", cityAr: "بورت أوف سبين", cityEn: "Port of Spain", countryAr: "ترينيداد وتوباغو", countryEn: "Trinidad and Tobago" },
  { iata: "ASU", nameAr: "مطار أسونسيون الدولي", nameEn: "Silvio Pettirossi International Airport", cityAr: "أسونسيون", cityEn: "Asunción", countryAr: "باراغواي", countryEn: "Paraguay" },
  { iata: "POM", nameAr: "مطار بورت مورسبي الدولي", nameEn: "Port Moresby Jacksons International Airport", cityAr: "بورت مورسبي", cityEn: "Port Moresby", countryAr: "بابوا غينيا الجديدة", countryEn: "Papua New Guinea" },
  { iata: "APW", nameAr: "مطار أبيا الدولي", nameEn: "Faleolo International Airport", cityAr: "أبيا", cityEn: "Apia", countryAr: "ساموا", countryEn: "Samoa" },
  { iata: "TBU", nameAr: "مطار نوكوالوفا الدولي", nameEn: "Fua'amotu International Airport", cityAr: "نوكوالوفا", cityEn: "Nukuʻalofa", countryAr: "تونغا", countryEn: "Tonga" },
  { iata: "VLI", nameAr: "مطار بورت فيلا الدولي", nameEn: "Bauerfield International Airport", cityAr: "بورت فيلا", cityEn: "Port Vila", countryAr: "فانواتو", countryEn: "Vanuatu" },
  { iata: "ROR", nameAr: "مطار كورور الدولي", nameEn: "Roman Tmetuchl International Airport", cityAr: "كورور", cityEn: "Koror", countryAr: "بالاو", countryEn: "Palau" },
  // Coverage batch 2 gateways (owner's list, confirmed in OurAirports)
  { iata: "NBE", nameAr: "مطار الحمامات الدولي", nameEn: "Enfidha - Hammamet International Airport", cityAr: "الحمامات", cityEn: "Hammamet", countryAr: "تونس", countryEn: "Tunisia" },
  { iata: "GEO", nameAr: "مطار جورج تاون الدولي", nameEn: "Cheddi Jagan International Airport", cityAr: "جورج تاون", cityEn: "Georgetown", countryAr: "غيانا", countryEn: "Guyana" },
  { iata: "PBM", nameAr: "مطار باراماريبو الدولي", nameEn: "Johan Adolf Pengel International Airport", cityAr: "باراماريبو", cityEn: "Paramaribo", countryAr: "سورينام", countryEn: "Suriname" },
  // Coverage batch 2 gateways (owner's list, confirmed in OurAirports)
  { iata: "ABT", nameAr: "مطار الباحة", nameEn: "King Saud Bin Abdulaziz (Al Baha) Airport", cityAr: "الباحة", cityEn: "Al Baha", countryAr: "السعودية", countryEn: "Saudi Arabia" },
  { iata: "HOF", nameAr: "مطار الأحساء الدولي", nameEn: "Al-Ahsa International Airport", cityAr: "الأحساء", cityEn: "Al Ahsa", countryAr: "السعودية", countryEn: "Saudi Arabia" },
  { iata: "EAM", nameAr: "مطار نجران", nameEn: "Najran Domestic Airport", cityAr: "نجران", cityEn: "Najran", countryAr: "السعودية", countryEn: "Saudi Arabia" },
  { iata: "DLM", nameAr: "مطار فتحية الدولي", nameEn: "Dalaman International Airport", cityAr: "فتحية", cityEn: "Fethiye", countryAr: "تركيا", countryEn: "Turkey" },
  { iata: "GBB", nameAr: "مطار شكي الدولي", nameEn: "Gabala International Airport", cityAr: "شكي", cityEn: "Sheki", countryAr: "أذربيجان", countryEn: "Azerbaijan" },
  { iata: "KCH", nameAr: "مطار كوتشينغ الدولي", nameEn: "Kuching International Airport", cityAr: "كوتشينغ", cityEn: "Kuching", countryAr: "ماليزيا", countryEn: "Malaysia" },
  { iata: "KNO", nameAr: "مطار بحيرة توبا الدولي", nameEn: "Kualanamu International Airport", cityAr: "بحيرة توبا", cityEn: "Lake Toba", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "CEI", nameAr: "مطار تشيانغ راي الدولي", nameEn: "Mae Fah Luang - Chiang Rai International Airport", cityAr: "تشيانغ راي", cityEn: "Chiang Rai", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "RMF", nameAr: "مطار مرسى علم الدولي", nameEn: "Marsa Alam International Airport", cityAr: "مرسى علم", cityEn: "Marsa Alam", countryAr: "مصر", countryEn: "Egypt" },
  { iata: "KHS", nameAr: "مطار خصب", nameEn: "Khasab Airport", cityAr: "خصب", cityEn: "Khasab", countryAr: "عُمان", countryEn: "Oman" },
  { iata: "UGC", nameAr: "مطار خيوة الدولي", nameEn: "Urgench International Airport", cityAr: "خيوة", cityEn: "Khiva", countryAr: "أوزبكستان", countryEn: "Uzbekistan" },
  { iata: "NAP", nameAr: "مطار أمالفي الدولي", nameEn: "Naples International Airport", cityAr: "أمالفي", cityEn: "Amalfi", countryAr: "إيطاليا", countryEn: "Italy" },
  // Coverage batch 2 gateways (owner's list, confirmed in OurAirports)
  { iata: "GRZ", nameAr: "مطار غراتس", nameEn: "Graz Airport", cityAr: "غراتس", cityEn: "Graz", countryAr: "النمسا", countryEn: "Austria" },
  { iata: "INN", nameAr: "مطار إنسبروك", nameEn: "Innsbruck Airport", cityAr: "فوغن", cityEn: "Fügen", countryAr: "النمسا", countryEn: "Austria" },
  { iata: "LNZ", nameAr: "مطار لينتس", nameEn: "Linz-Hörsching Airport", cityAr: "لينتس", cityEn: "Linz", countryAr: "النمسا", countryEn: "Austria" },
  { iata: "SZG", nameAr: "مطار سالزبورغ", nameEn: "Salzburg Airport", cityAr: "ميترزيل", cityEn: "Mittersill", countryAr: "النمسا", countryEn: "Austria" },
  { iata: "KLU", nameAr: "مطار كلاغنفورت", nameEn: "Klagenfurt Airport", cityAr: "باد كلاينكيرشهايم", cityEn: "Bad Kleinkirchheim", countryAr: "النمسا", countryEn: "Austria" },
  { iata: "LUG", nameAr: "مطار لوغانو", nameEn: "Lugano Airport", cityAr: "لوغانو", cityEn: "Lugano", countryAr: "سويسرا", countryEn: "Switzerland" },
  { iata: "BSL", nameAr: "مطار بازل", nameEn: "EuroAirport Basel–Mulhouse–Freiburg", cityAr: "بازل", cityEn: "Basel", countryAr: "سويسرا", countryEn: "Switzerland" },
  { iata: "BRN", nameAr: "مطار برن", nameEn: "Bern Airport", cityAr: "غشتاد", cityEn: "Gstaad", countryAr: "سويسرا", countryEn: "Switzerland" },
  { iata: "PSD", nameAr: "مطار بورسعيد الدولي", nameEn: "Port Said International Airport", cityAr: "بورسعيد", cityEn: "Port Said", countryAr: "مصر", countryEn: "Egypt" },
  { iata: "DBB", nameAr: "مطار العلمين الدولي", nameEn: "El Alamein International Airport", cityAr: "العلمين", cityEn: "El Alamein", countryAr: "مصر", countryEn: "Egypt" },
  { iata: "MLG", nameAr: "مطار مالانغ", nameEn: "Abdul Rachman Saleh Airport", cityAr: "مالانغ", cityEn: "Malang", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "BTH", nameAr: "مطار جزيرة باتام الدولي", nameEn: "Hang Nadim International Airport", cityAr: "جزيرة باتام", cityEn: "Batam", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "UPG", nameAr: "مطار مكاسار الدولي", nameEn: "Sultan Hasanuddin International Airport", cityAr: "مكاسار", cityEn: "Makassar", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "TKG", nameAr: "مطار بندر لامبونغ الدولي", nameEn: "Radin Inten II International Airport", cityAr: "بندر لامبونغ", cityEn: "Bandar Lampung", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "SRG", nameAr: "مطار سمارانغ", nameEn: "Jenderal Ahmad Yani Airport", cityAr: "هضبة ديينغ", cityEn: "Dieng Plateau", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "PKU", nameAr: "مطار بكنبارو الدولي", nameEn: "Sultan Syarif Kasim II International Airport / Roesmin Nurjadin AFB", cityAr: "بكنبارو", cityEn: "Pekanbaru", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "PLM", nameAr: "مطار باليمبانغ", nameEn: "Sultan Mahmud Badaruddin II Airport", cityAr: "باليمبانغ", cityEn: "Palembang", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "BPN", nameAr: "مطار باليكبابان الدولي", nameEn: "Sultan Aji Muhammad Sulaiman Sepinggan International Airport", cityAr: "باليكبابان", cityEn: "Balikpapan", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "CXP", nameAr: "مطار تشيلاتشاب", nameEn: "Tunggul Wulung Airport", cityAr: "بورووكرتو", cityEn: "Purwokerto", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "YIA", nameAr: "مطار يوغياكارتا الدولي", nameEn: "Yogyakarta International Airport", cityAr: "ماغيلانغ", cityEn: "Magelang", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "PDG", nameAr: "مطار بادانغ الدولي", nameEn: "Minangkabau International Airport", cityAr: "بادانغ", cityEn: "Padang", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "MDC", nameAr: "مطار مانادو الدولي", nameEn: "Sam Ratulangi International Airport", cityAr: "مانادو", cityEn: "Manado", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "KJT", nameAr: "مطار كيرتاجاتي", nameEn: "Kertajati International Airport", cityAr: "شيريبون", cityEn: "Cirebon", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "HLP", nameAr: "مطار جاكرتا حليم", nameEn: "Halim Perdanakusuma International Airport", cityAr: "كاراوانغ", cityEn: "Karawang", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "DJB", nameAr: "مطار جامبي", nameEn: "Sultan Thaha Airport", cityAr: "جامبي", cityEn: "Jambi", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "BDO", nameAr: "مطار باندونغ", nameEn: "Husein Sastranegara International Airport", cityAr: "غاروت", cityEn: "Garut", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "BDJ", nameAr: "مطار بنجرماسين الدولي", nameEn: "Syamsudin Noor International Airport", cityAr: "بنجرماسين", cityEn: "Banjarmasin", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "SUB", nameAr: "مطار سورابايا (جواندا) الدولي", nameEn: "Juanda International Airport", cityAr: "جمبر", cityEn: "Jember", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "DHX", nameAr: "مطار كيديري الدولي", nameEn: "Dhoho International Airport", cityAr: "كيديري", cityEn: "Kediri", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "PKY", nameAr: "مطار بالانغكارايا", nameEn: "Tjilik Riwut Airport", cityAr: "بالانغكارايا", cityEn: "Palangkaraya", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "PNK", nameAr: "مطار بونتياناك الدولي", nameEn: "Supadio International Airport", cityAr: "بونتياناك", cityEn: "Pontianak", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "BKS", nameAr: "مطار بنغكولو", nameEn: "Fatmawati Soekarno Airport", cityAr: "بنغكولو", cityEn: "Bengkulu", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "KOE", nameAr: "مطار كوبانغ", nameEn: "El Tari Airport", cityAr: "كوبانغ", cityEn: "Kupang", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "SOC", nameAr: "مطار سولو (أديسومارمو) الدولي", nameEn: "Adisoemarmo International Airport", cityAr: "سولو", cityEn: "Solo", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "PLW", nameAr: "مطار بالو", nameEn: "Mutiara - SIS Al-Jufrie Airport", cityAr: "بالو", cityEn: "Palu", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "SOQ", nameAr: "مطار سورونغ", nameEn: "Domine Eduard Osok Airport", cityAr: "جزر راجا أمبات", cityEn: "Raja Ampat", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "TJQ", nameAr: "مطار جزيرة بيليتونغ الدولي", nameEn: "H A S Hanandjoeddin International Airport", cityAr: "جزيرة بيليتونغ", cityEn: "Belitung", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "KXB", nameAr: "مطار كولاكا", nameEn: "Sangia Nibandera Airport", cityAr: "كينداري", cityEn: "Kendari", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "ENE", nameAr: "مطار إندي", nameEn: "H. Hasan Aroeboesman (Ende) Airport", cityAr: "إندي", cityEn: "Ende", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "ERH", nameAr: "مطار الرشيدية", nameEn: "Moulay Ali Cherif Airport", cityAr: "مرزوكة", cityEn: "Merzouga", countryAr: "المغرب", countryEn: "Morocco" },
  { iata: "ESU", nameAr: "مطار الصويرة", nameEn: "Essaouira-Mogador Airport", cityAr: "الصويرة", cityEn: "Essaouira", countryAr: "المغرب", countryEn: "Morocco" },
  { iata: "OZZ", nameAr: "مطار ورزازات الدولي", nameEn: "Ouarzazate International Airport", cityAr: "ورزازات", cityEn: "Ouarzazate", countryAr: "المغرب", countryEn: "Morocco" },
  { iata: "VIL", nameAr: "مطار الداخلة", nameEn: "Dakhla Airport", cityAr: "الداخلة", cityEn: "Dakhla", countryAr: "المغرب", countryEn: "Morocco" },
  { iata: "FEZ", nameAr: "مطار فاس سايس الدولي", nameEn: "Fes Saïss International Airport", cityAr: "مكناس", cityEn: "Meknes", countryAr: "المغرب", countryEn: "Morocco" },
  { iata: "OZG", nameAr: "مطار زاكورة", nameEn: "Zagora Airport", cityAr: "امحاميد الغزلان", cityEn: "M'Hamid El Ghizlane", countryAr: "المغرب", countryEn: "Morocco" },
  { iata: "JHB", nameAr: "مطار جوهور باهرو الدولي", nameEn: "Senai International Airport", cityAr: "جوهور باهرو", cityEn: "Johor Bahru", countryAr: "ماليزيا", countryEn: "Malaysia" },
  { iata: "KUA", nameAr: "مطار كوانتان", nameEn: "Kuantan Airport", cityAr: "كوانتان", cityEn: "Kuantan", countryAr: "ماليزيا", countryEn: "Malaysia" },
  { iata: "KBR", nameAr: "مطار كوتا بهارو", nameEn: "Sultan Ismail Petra Airport", cityAr: "كوتا بهارو", cityEn: "Kota Bharu", countryAr: "ماليزيا", countryEn: "Malaysia" },
  { iata: "TGG", nameAr: "مطار كوالا ترنغانو", nameEn: "Sultan Mahmud Airport", cityAr: "كوالا ترنغانو", cityEn: "Kuala Terengganu", countryAr: "ماليزيا", countryEn: "Malaysia" },
  { iata: "AOR", nameAr: "مطار ألور سيتار", nameEn: "Sultan Abdul Halim Airport", cityAr: "ألور سيتار", cityEn: "Alor Setar", countryAr: "ماليزيا", countryEn: "Malaysia" },
  { iata: "MYY", nameAr: "مطار ميري", nameEn: "Miri Airport", cityAr: "ميري", cityEn: "Miri", countryAr: "ماليزيا", countryEn: "Malaysia" },
  { iata: "SZB", nameAr: "مطار سلطان عبد العزيز شاه (سوبانغ)", nameEn: "Sultan Abdul Aziz Shah International Airport", cityAr: "كوالا سلانغور", cityEn: "Kuala Selangor", countryAr: "ماليزيا", countryEn: "Malaysia" },
  { iata: "IPH", nameAr: "مطار إيبوه", nameEn: "Sultan Azlan Shah Airport", cityAr: "جزيرة بانكور", cityEn: "Pangkor Island", countryAr: "ماليزيا", countryEn: "Malaysia" },
  { iata: "MKZ", nameAr: "مطار ملقا الدولي", nameEn: "Malacca International Airport", cityAr: "موار", cityEn: "Muar", countryAr: "ماليزيا", countryEn: "Malaysia" },
  { iata: "BTU", nameAr: "مطار بينتولو", nameEn: "Bintulu Airport", cityAr: "بينتولو", cityEn: "Bintulu", countryAr: "ماليزيا", countryEn: "Malaysia" },
  { iata: "LGK", nameAr: "مطار لنكاوي الدولي", nameEn: "Langkawi International Airport", cityAr: "كانغار", cityEn: "Kangar", countryAr: "ماليزيا", countryEn: "Malaysia" },
  { iata: "TOD", nameAr: "مطار تيومان", nameEn: "Tioman Airport", cityAr: "ميرسينغ", cityEn: "Mersing", countryAr: "ماليزيا", countryEn: "Malaysia" },
  { iata: "LBU", nameAr: "مطار جزيرة لابوان", nameEn: "Labuan Airport", cityAr: "جزيرة لابوان", cityEn: "Labuan", countryAr: "ماليزيا", countryEn: "Malaysia" },
  { iata: "PEN", nameAr: "مطار بينانغ الدولي", nameEn: "Penang International Airport", cityAr: "بينانغ", cityEn: "Penang", countryAr: "ماليزيا", countryEn: "Malaysia" },
  { iata: "LDU", nameAr: "مطار لاهد داتو", nameEn: "Lahad Datu Airport", cityAr: "لاهد داتو", cityEn: "Lahad Datu", countryAr: "ماليزيا", countryEn: "Malaysia" },
  { iata: "HDY", nameAr: "مطار هات ياي الدولي", nameEn: "Hat Yai International Airport", cityAr: "هات ياي", cityEn: "Hat Yai", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "TST", nameAr: "مطار ترانغ", nameEn: "Trang Airport", cityAr: "جزيرة كوه لانتا", cityEn: "Koh Lanta", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "NNT", nameAr: "مطار نان", nameEn: "Nan Airport", cityAr: "نان", cityEn: "Nan", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "TDX", nameAr: "مطار ترات", nameEn: "Trat Airport", cityAr: "ترات", cityEn: "Trat", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "PHY", nameAr: "مطار فيتشابون", nameEn: "Phetchabun Airport", cityAr: "خاو كو", cityEn: "Khao Kho", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "BFV", nameAr: "مطار بوريرام", nameEn: "Buri Ram Airport", cityAr: "كورات (ناخون راتشاسيما)", cityEn: "Korat (Nakhon Ratchasima)", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "HHQ", nameAr: "مطار هوا هين", nameEn: "Hua Hin Airport", cityAr: "براتشواب خيري خان", cityEn: "Prachuap Khiri Khan", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "HGN", nameAr: "مطار ماي هونغ سون", nameEn: "Mae Hong Son Airport", cityAr: "باي", cityEn: "Pai", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "CJM", nameAr: "مطار تشومفون", nameEn: "Chumphon Airport", cityAr: "تشومفون", cityEn: "Chumphon", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "LPT", nameAr: "مطار لامبانغ", nameEn: "Lampang Airport", cityAr: "لامبانغ", cityEn: "Lampang", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "LOE", nameAr: "مطار لوي", nameEn: "Loei Airport", cityAr: "تشيانغ خان", cityEn: "Chiang Khan", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "PHS", nameAr: "مطار فيتسانولوك", nameEn: "Phitsanulok Airport", cityAr: "فيتسانولوك", cityEn: "Phitsanulok", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "UTP", nameAr: "مطار يو تاباو (رايونغ - باتايا)", nameEn: "U-Tapao–Rayong–Pattaya International Airport", cityAr: "جزيرة كوه ساميت", cityEn: "Koh Samet", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "CNX", nameAr: "مطار شيانغ ماي الدولي", nameEn: "Chiang Mai International Airport", cityAr: "تشيانغ داو", cityEn: "Chiang Dao", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "KOP", nameAr: "مطار ناخون فانوم", nameEn: "Nakhon Phanom Airport", cityAr: "ناخون فانوم", cityEn: "Nakhon Phanom", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "UNN", nameAr: "مطار رانونغ", nameEn: "Ranong Airport", cityAr: "رانونغ", cityEn: "Ranong", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "UTH", nameAr: "مطار أودون ثاني الدولي", nameEn: "Udon Thani International Airport", cityAr: "نونغ كاي", cityEn: "Nong Khai", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "KKC", nameAr: "مطار خون كاين", nameEn: "Khon Kaen Airport", cityAr: "تشايافوم", cityEn: "Chaiyaphum", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "ROI", nameAr: "مطار روي إت", nameEn: "Roi Et Airport", cityAr: "ماها ساراخام", cityEn: "Maha Sarakham", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "GZP", nameAr: "مطار ألانيا غازي باشا", nameEn: "Gazipaşa-Alanya Airport", cityAr: "ألانيا", cityEn: "Alanya", countryAr: "تركيا", countryEn: "Turkey" },
  { iata: "EDO", nameAr: "مطار باليكسير (أدرميت)", nameEn: "Balıkesir Koca Seyit Airport", cityAr: "أيفاليك", cityEn: "Ayvalık", countryAr: "تركيا", countryEn: "Turkey" },
  { iata: "MQM", nameAr: "مطار ماردين", nameEn: "Mardin Airport", cityAr: "ماردين", cityEn: "Mardin", countryAr: "تركيا", countryEn: "Turkey" },
  { iata: "CKZ", nameAr: "مطار جناق قلعة", nameEn: "Çanakkale Airport", cityAr: "جناق قلعة", cityEn: "Çanakkale", countryAr: "تركيا", countryEn: "Turkey" },
  { iata: "AOE", nameAr: "مطار إسكي شهير", nameEn: "Hasan Polatkan Airport", cityAr: "إسكي شهير", cityEn: "Eskişehir", countryAr: "تركيا", countryEn: "Turkey" },
  { iata: "COV", nameAr: "مطار تشوكوروفا الدولي (أضنة - مرسين)", nameEn: "Çukurova International Airport", cityAr: "مرسين", cityEn: "Mersin", countryAr: "تركيا", countryEn: "Turkey" },
  { iata: "GZT", nameAr: "مطار غازي عنتاب الدولي", nameEn: "Gaziantep Oğuzeli International Airport", cityAr: "غازي عنتاب", cityEn: "Gaziantep", countryAr: "تركيا", countryEn: "Turkey" },
  { iata: "DNZ", nameAr: "مطار دنيزلي", nameEn: "Çardak Airport", cityAr: "باموكالي", cityEn: "Pamukkale", countryAr: "تركيا", countryEn: "Turkey" },
  { iata: "KYA", nameAr: "مطار قونية", nameEn: "Konya Airport", cityAr: "قونية", cityEn: "Konya", countryAr: "تركيا", countryEn: "Turkey" },
  { iata: "ASR", nameAr: "مطار قيصري الدولي", nameEn: "Kayseri Erkilet International Airport", cityAr: "قيصري", cityEn: "Kayseri", countryAr: "تركيا", countryEn: "Turkey" },
  // Coverage batch 2 gateways (owner's list, confirmed in OurAirports)
  { iata: "MUH", nameAr: "مطار مرسى مطروح", nameEn: "Mersa Matruh International Airport", cityAr: "واحة سيوة", cityEn: "Siwa Oasis", countryAr: "مصر", countryEn: "Egypt" },
  { iata: "AAP", nameAr: "مطار ساماريندا الدولي", nameEn: "Aji Pangeran Tumenggung Pranoto International Airport", cityAr: "ساماريندا", cityEn: "Samarinda", countryAr: "إندونيسيا", countryEn: "Indonesia" },
  { iata: "TTU", nameAr: "مطار تطوان", nameEn: "Sania Ramel Airport", cityAr: "تطوان", cityEn: "Tetouan", countryAr: "المغرب", countryEn: "Morocco" },
  { iata: "SDK", nameAr: "مطار سانداكان", nameEn: "Sandakan Airport", cityAr: "سانداكان", cityEn: "Sandakan", countryAr: "ماليزيا", countryEn: "Malaysia" },
  { iata: "TWU", nameAr: "مطار تاواو", nameEn: "Tawau Airport", cityAr: "سيمبورنا", cityEn: "Semporna", countryAr: "ماليزيا", countryEn: "Malaysia" },
  { iata: "SBW", nameAr: "مطار سيبو", nameEn: "Sibu Airport", cityAr: "سيبو", cityEn: "Sibu", countryAr: "ماليزيا", countryEn: "Malaysia" },
  { iata: "NST", nameAr: "مطار ناخون سي ثامارات", nameEn: "Nakhon Si Thammarat Airport", cityAr: "ناخون سي ثامارات", cityEn: "Nakhon Si Thammarat", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "URT", nameAr: "مطار سورات ثاني", nameEn: "Surat Thani Airport", cityAr: "سورات ثاني", cityEn: "Surat Thani", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "UBP", nameAr: "مطار أوبون راتشاثاني", nameEn: "Ubon Ratchathani Airport", cityAr: "أوبون راتشاثاني", cityEn: "Ubon Ratchathani", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "THS", nameAr: "مطار سوكوثاي", nameEn: "Sukhothai Airport", cityAr: "سوكوثاي", cityEn: "Sukhothai", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "MAQ", nameAr: "مطار ماي سوت", nameEn: "Mae Sot Airport", cityAr: "تاك", cityEn: "Tak", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "PXR", nameAr: "مطار سورين", nameEn: "Surin Airport", cityAr: "سورين", cityEn: "Surin", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "SNO", nameAr: "مطار ساكون ناخون", nameEn: "Sakon Nakhon Airport", cityAr: "ساكون ناخون", cityEn: "Sakon Nakhon", countryAr: "تايلاند", countryEn: "Thailand" },
  { iata: "RZV", nameAr: "مطار ريزه", nameEn: "Rize–Artvin Airport", cityAr: "ريزه", cityEn: "Rize", countryAr: "تركيا", countryEn: "Turkey" },
  { iata: "GNY", nameAr: "مطار شانلي أورفا", nameEn: "Şanlıurfa GAP Airport", cityAr: "شانلي أورفا", cityEn: "Şanlıurfa", countryAr: "تركيا", countryEn: "Turkey" },
  { iata: "SZF", nameAr: "مطار سامسون", nameEn: "Samsun-Çarşamba Airport", cityAr: "سامسون", cityEn: "Samsun", countryAr: "تركيا", countryEn: "Turkey" },
  { iata: "VAN", nameAr: "مطار وان", nameEn: "Van Ferit Melen Airport", cityAr: "وان", cityEn: "Van", countryAr: "تركيا", countryEn: "Turkey" },
  { iata: "ONQ", nameAr: "مطار زونغولداك", nameEn: "Zonguldak Çaycuma Airport", cityAr: "سافرانبولو", cityEn: "Safranbolu", countryAr: "تركيا", countryEn: "Turkey" },
];

/**
 * City codes that stand for every airport of a city ("PAR" is CDG and ORY),
 * mapped to its main airport for the city, country and names. Searches and
 * suggestions use them, and without this the page read "PAR" for Paris.
 */
const CITY_CODES: Record<string, string> = {
  PAR: "CDG", LON: "LHR", NYC: "JFK", MIL: "MXP", ROM: "FCO", TYO: "HND", MOW: "SVO",
  WAS: "IAD", CHI: "ORD", STO: "ARN", BUH: "OTP", SEL: "ICN", BJS: "PEK", SHA: "PVG",
  OSA: "KIX", JKT: "CGK", YTO: "YYZ", SAO: "GRU", RIO: "GIG", BUE: "EZE", REK: "KEF",
};

export function findAirport(code: string): Airport | undefined {
  const c = code.trim().toUpperCase();
  const exact = AIRPORTS.find((a) => a.iata === c);
  if (exact || !CITY_CODES[c]) return exact;
  const main = AIRPORTS.find((a) => a.iata === CITY_CODES[c]);
  // The city, under its own code: "PAR — باريس", not one of its airports.
  return main ? { ...main, iata: c, nameAr: main.cityAr, nameEn: main.cityEn } : undefined;
}

export function airportLabel(code: string, locale: "ar" | "en"): string {
  const a = findAirport(code);
  if (!a) return code;
  // IATA code first, so once an airport is picked the field itself confirms
  // exactly which one — e.g. "RUH مطار الملك خالد الدولي - الرياض".
  return locale === "ar" ? `${a.iata} ${a.nameAr} - ${a.cityAr}` : `${a.iata} ${a.nameEn} - ${a.cityEn}`;
}

/** The short form for summaries and the trip bar: «الرياض RUH» (the full name stays in the fields). */
export function airportShort(code: string, fallback: string, locale: "ar" | "en"): string {
  const a = findAirport(code);
  if (!a) return fallback || code;
  return `${locale === "ar" ? a.cityAr : a.cityEn} ${a.iata}`;
}

// Matches by IATA code, airport name, city, or country (in either language)
// so typing a country ("السعودية") surfaces every airport within it.
export function searchAirports(query: string, limit = 8): Airport[] {
  const q = query.trim();
  if (!q) return [];
  const matches = AIRPORTS.filter(
    (a) =>
      searchMatches(
        [a.iata, a.nameAr, a.nameEn, a.cityAr, a.cityEn, a.countryAr, a.countryEn],
        q
      )
  );
  // A city with several airports also comes as itself — "London · all
  // airports" (LON) — first: a search on the city code covers Stansted and
  // Luton too, where the low-cost fares often are, which a search on
  // Heathrow alone never shows.
  const out: Airport[] = [];
  const seen = new Set<string>();
  for (const a of matches) {
    const code = Object.keys(CITY_CODES).find((c) => {
      const main = AIRPORTS.find((m) => m.iata === CITY_CODES[c]);
      return main && main.cityEn === a.cityEn && main.countryEn === a.countryEn;
    });
    if (code && !seen.has(code)) {
      seen.add(code);
      out.push({ ...a, iata: code, nameAr: "كل المطارات", nameEn: "All airports" });
    }
    out.push(a);
  }
  return out.slice(0, limit);
}

