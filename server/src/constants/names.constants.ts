interface RegionNamePool {
  first: readonly string[]
  last: readonly string[]
}

export const REGION_NAME_POOLS: Record<string, RegionNamePool> = {
  IN: {
    first: [
      'Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Sai', 'Reyansh', 'Ayaan', 'Krishna', 'Ishaan',
      'Ananya', 'Diya', 'Saanvi', 'Aadhya', 'Kavya', 'Meera', 'Riya', 'Priya', 'Neha', 'Ishita',
      'Rohan', 'Kabir', 'Siddharth', 'Vikram', 'Nikhil', 'Pranav', 'Karthik', 'Varun', 'Dev', 'Harsh',
      'Tanvi', 'Shreya', 'Pooja', 'Nandini', 'Aditi', 'Sneha', 'Tara', 'Zoya', 'Mira', 'Ira',
    ],
    last: [
      'Sharma', 'Verma', 'Patel', 'Reddy', 'Nair', 'Iyer', 'Gupta', 'Mehta', 'Kapoor', 'Malhotra',
      'Joshi', 'Kulkarni', 'Deshmukh', 'Rao', 'Menon', 'Bose', 'Chatterjee', 'Banerjee', 'Singh', 'Kumar',
      'Agarwal', 'Bhat', 'Chopra', 'Khanna', 'Mishra', 'Pandey', 'Tiwari', 'Saxena', 'Choudhary', 'Sinha',
    ],
  },
  US: {
    first: [
      'Emma', 'Liam', 'Olivia', 'Noah', 'Ava', 'Ethan', 'Sophia', 'Mason', 'Isabella', 'Lucas',
      'Mia', 'Logan', 'Charlotte', 'Jacob', 'Amelia', 'Jackson', 'Harper', 'Aiden', 'Evelyn', 'Caleb',
      'Abigail', 'Owen', 'Emily', 'Carter', 'Madison', 'Wyatt', 'Scarlett', 'Julian', 'Chloe', 'Nathan',
      'Grace', 'Henry', 'Zoey', 'Leo', 'Hannah', 'Daniel', 'Lily', 'Gabriel', 'Nora', 'Samuel',
    ],
    last: [
      'Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Miller', 'Davis', 'Wilson', 'Anderson', 'Taylor',
      'Thomas', 'Moore', 'Jackson', 'Martin', 'Lee', 'Thompson', 'White', 'Harris', 'Clark', 'Lewis',
      'Robinson', 'Walker', 'Young', 'Allen', 'King', 'Wright', 'Scott', 'Torres', 'Hill', 'Adams',
    ],
  },
  KR: {
    first: [
      'Jiwoo', 'Minjun', 'Seojun', 'Haerin', 'Doyun', 'Soyeon', 'Jiwon', 'Hyunwoo', 'Yuna', 'Jisoo',
      'Taehyung', 'Subin', 'Eunwoo', 'Chaewon', 'Jungkook', 'Minseo', 'Seoyeon', 'Jaehyun', 'Nayeon', 'Donghyun',
      'Yeji', 'Sunghoon', 'Bora', 'Junho', 'Hyejin', 'Seungmin', 'Dahyun', 'Kyungsoo', 'Jiyeon', 'Woobin',
      'Sora', 'Hyunjin', 'Yerin', 'Changmin', 'Soojin', 'Minho', 'Gaeul', 'Jinyoung', 'Eunji', 'Haneul',
    ],
    last: [
      'Kim', 'Lee', 'Park', 'Choi', 'Jung', 'Kang', 'Cho', 'Yoon', 'Jang', 'Lim',
      'Han', 'Oh', 'Seo', 'Shin', 'Kwon', 'Hwang', 'Ahn', 'Song', 'Ryu', 'Hong',
      'Jeon', 'Ko', 'Moon', 'Yang', 'Son', 'Bae', 'Baek', 'Heo', 'Nam', 'Sim',
    ],
  },
  JP: {
    first: [
      'Haruto', 'Yui', 'Sota', 'Hina', 'Ren', 'Aoi', 'Yuto', 'Sakura', 'Riku', 'Mei',
      'Kaito', 'Rin', 'Asahi', 'Koharu', 'Minato', 'Yuna', 'Itsuki', 'Akari', 'Hinata', 'Mio',
      'Takumi', 'Ayaka', 'Kenji', 'Natsuki', 'Daiki', 'Haruka', 'Ryota', 'Kaede', 'Shota', 'Nanami',
      'Koji', 'Chihiro', 'Tsubasa', 'Mao', 'Yusuke', 'Emi', 'Naoki', 'Saki', 'Kazuki', 'Reina',
    ],
    last: [
      'Sato', 'Suzuki', 'Takahashi', 'Tanaka', 'Watanabe', 'Ito', 'Yamamoto', 'Nakamura', 'Kobayashi', 'Kato',
      'Yoshida', 'Yamada', 'Sasaki', 'Yamaguchi', 'Matsumoto', 'Inoue', 'Kimura', 'Hayashi', 'Shimizu', 'Yamazaki',
      'Mori', 'Abe', 'Ikeda', 'Hashimoto', 'Ishikawa', 'Ogawa', 'Maeda', 'Fujita', 'Okada', 'Goto',
    ],
  },
  FR: {
    first: [
      'Camille', 'Gabriel', 'Emma', 'Louis', 'Louise', 'Lucas', 'Jade', 'Hugo', 'Alice', 'Arthur',
      'Chloé', 'Jules', 'Léa', 'Raphaël', 'Manon', 'Adam', 'Inès', 'Léo', 'Zoé', 'Nathan',
      'Clara', 'Théo', 'Juliette', 'Paul', 'Lucie', 'Maxime', 'Eva', 'Antoine', 'Margaux', 'Alexandre',
      'Sarah', 'Thomas', 'Romane', 'Clément', 'Anaïs', 'Victor', 'Océane', 'Baptiste', 'Éléna', 'Nicolas',
    ],
    last: [
      'Martin', 'Bernard', 'Thomas', 'Petit', 'Robert', 'Richard', 'Durand', 'Dubois', 'Moreau', 'Laurent',
      'Simon', 'Michel', 'Lefebvre', 'Leroy', 'Roux', 'David', 'Bertrand', 'Morel', 'Fournier', 'Girard',
      'Bonnet', 'Dupont', 'Lambert', 'Fontaine', 'Rousseau', 'Vincent', 'Muller', 'Lefevre', 'Faure', 'Andre',
    ],
  },
  ES: {
    first: [
      'Lucía', 'Mateo', 'Sofía', 'Martín', 'María', 'Lucas', 'Paula', 'Hugo', 'Valeria', 'Daniel',
      'Daniela', 'Alejandro', 'Alba', 'Pablo', 'Julia', 'Álvaro', 'Carla', 'Adrián', 'Sara', 'David',
      'Elena', 'Javier', 'Carmen', 'Diego', 'Claudia', 'Mario', 'Irene', 'Marcos', 'Marta', 'Carlos',
      'Noa', 'Sergio', 'Nerea', 'Jorge', 'Laura', 'Raúl', 'Beatriz', 'Iván', 'Alicia', 'Rubén',
    ],
    last: [
      'García', 'Rodríguez', 'González', 'Fernández', 'López', 'Martínez', 'Sánchez', 'Pérez', 'Gómez', 'Martín',
      'Jiménez', 'Ruiz', 'Hernández', 'Díaz', 'Moreno', 'Muñoz', 'Álvarez', 'Romero', 'Alonso', 'Gutiérrez',
      'Navarro', 'Torres', 'Domínguez', 'Vázquez', 'Ramos', 'Gil', 'Ramírez', 'Serrano', 'Blanco', 'Molina',
    ],
  },
  BR: {
    first: [
      'Helena', 'Miguel', 'Alice', 'Arthur', 'Laura', 'Heitor', 'Manuela', 'Bernardo', 'Valentina', 'Davi',
      'Sophia', 'Theo', 'Isabella', 'Gabriel', 'Heloísa', 'Pedro', 'Luíza', 'Matheus', 'Júlia', 'Lucas',
      'Beatriz', 'Rafael', 'Mariana', 'Guilherme', 'Lara', 'Enzo', 'Lívia', 'Felipe', 'Giovanna', 'Bruno',
      'Camila', 'Thiago', 'Carolina', 'Leonardo', 'Amanda', 'Gustavo', 'Letícia', 'Rodrigo', 'Fernanda', 'Caio',
    ],
    last: [
      'Silva', 'Santos', 'Oliveira', 'Souza', 'Rodrigues', 'Ferreira', 'Alves', 'Pereira', 'Lima', 'Gomes',
      'Costa', 'Ribeiro', 'Martins', 'Carvalho', 'Almeida', 'Lopes', 'Soares', 'Fernandes', 'Vieira', 'Barbosa',
      'Rocha', 'Dias', 'Nascimento', 'Andrade', 'Moreira', 'Nunes', 'Marques', 'Machado', 'Mendes', 'Freitas',
    ],
  },
  MX: {
    first: [
      'Sofía', 'Santiago', 'Valentina', 'Mateo', 'Regina', 'Sebastián', 'Camila', 'Leonardo', 'Ximena', 'Matías',
      'Victoria', 'Diego', 'Renata', 'Emiliano', 'Isabella', 'Daniel', 'Valeria', 'Alejandro', 'Mariana', 'Nicolás',
      'Natalia', 'Samuel', 'Fernanda', 'Gabriel', 'Andrea', 'Rodrigo', 'Paulina', 'Eduardo', 'Abril', 'Carlos',
      'Daniela', 'Andrés', 'Alexa', 'Fernando', 'Mónica', 'Javier', 'Ana', 'Miguel', 'Paola', 'Ricardo',
    ],
    last: [
      'Hernández', 'García', 'Martínez', 'López', 'González', 'Pérez', 'Rodríguez', 'Sánchez', 'Ramírez', 'Cruz',
      'Flores', 'Gómez', 'Morales', 'Vázquez', 'Jiménez', 'Reyes', 'Díaz', 'Torres', 'Gutiérrez', 'Ruiz',
      'Mendoza', 'Aguilar', 'Ortiz', 'Moreno', 'Castillo', 'Romero', 'Álvarez', 'Méndez', 'Chávez', 'Rivera',
    ],
  },
}

/** Picks a deterministic, culturally appropriate full name for a seeded user. */
export function buildRealisticName(region: string, index: number): string {
  const pool = REGION_NAME_POOLS[region] ?? REGION_NAME_POOLS.US!
  const first = pool.first[index % pool.first.length]!
  const last = pool.last[Math.floor(index / pool.first.length + index * 7) % pool.last.length]!
  return `${first} ${last}`
}
