import { Column, Entity, PrimaryColumn } from 'typeorm';

type Three = [string, string, string];

/** The three genres, artists and albums someone picks when they sign up. */
@Entity('user_preferences')
export class Preferences {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  uid: string;

  @Column({ type: 'simple-json' })
  genres: Three;

  @Column({ type: 'simple-json' })
  artists: Three;

  @Column({ type: 'simple-json' })
  albums: Three;
}
