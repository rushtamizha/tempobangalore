/** India's states and union territories, and the places a trip search may name without their state. */
export const INDIAN_STATES = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir",
  "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya",
  "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
  "Uttar Pradesh", "Uttarakhand", "West Bengal",
] as const;

/**
 * Trip destinations that a search may name without their state, filled in when a state is picked so the permit still
 * applies. The owner can remove or add places. The state's own name always counts and isn't listed.
 */
export const STATE_PLACES: Partial<Record<(typeof INDIAN_STATES)[number], string[]>> = {
  Kerala: ["Munnar", "Alleppey", "Alappuzha", "Kochi", "Cochin", "Ernakulam", "Wayanad", "Thekkady", "Kumarakom", "Vagamon", "Kovalam", "Varkala", "Trivandrum", "Thiruvananthapuram", "Kozhikode", "Calicut", "Kannur", "Thrissur", "Guruvayur", "Palakkad", "Athirappilly", "Sabarimala"],
  "Tamil Nadu": ["Chennai", "Ooty", "Udhagamandalam", "Coonoor", "Kotagiri", "Mudumalai", "Kodaikanal", "Hosur", "Krishnagiri", "Hogenakkal", "Dharmapuri", "Vellore", "Yercaud", "Salem", "Coimbatore", "Tiruvannamalai", "Madurai", "Rameswaram", "Kanyakumari", "Mahabalipuram", "Thanjavur", "Trichy", "Tiruchirappalli", "Velankanni"],
  "Andhra Pradesh": ["Tirupati", "Tirumala", "Srikalahasti", "Puttaparthi", "Lepakshi", "Horsley Hills", "Chittoor", "Anantapur", "Kurnool", "Srisailam", "Nellore", "Vijayawada", "Visakhapatnam", "Vizag"],
  Telangana: ["Hyderabad", "Secunderabad", "Warangal"],
  Goa: ["Panaji", "Panjim", "Calangute", "Baga", "Anjuna", "Candolim", "Margao", "Palolem", "Vasco da Gama"],
  Puducherry: ["Pondicherry"],
  Maharashtra: ["Mumbai", "Pune", "Kolhapur", "Shirdi", "Lonavala", "Mahabaleshwar"],
};
