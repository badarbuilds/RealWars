package com.badarbuilds.realwars;

import java.net.InetAddress;
import java.net.NetworkInterface;
import java.util.ArrayList;
import java.util.Collections;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import javax.net.SocketFactory;

public final class LanTest {
    private static final class Phone extends LinkedBlockingQueue<String> {
        final LanGame game = new LanGame(this::add);
        String expect(String... fields) throws Exception {
            String event = poll(4, TimeUnit.SECONDS);
            for (String field : fields)
                if (event == null || !event.contains(field))
                    throw new AssertionError("Missing " + field + " in " + event);
            return event;
        }
    }

    private static void check(InetAddress address, int size) throws Exception {
        ArrayList<Phone> players = new ArrayList<>();
        Phone host = new Phone();
        players.add(host);
        try {
            host.game.host(address, size);
            String first = host.expect("wait", "\"id\":0", "\"team\":0", "\"count\":1");
            String code = first.split("\"code\":\"")[1].substring(0,12);
            host.game.start(); // Ignored before full.
            for (int i=1; i<size; i++) {
                Phone p = new Phone();
                players.add(p);
                p.game.join(code, SocketFactory.getDefault());
                for (int j=0;j<=i;j++) {
                    players.get(j).expect("wait", "\"id\":" + j, "\"count\":" + (i+1),
                            "\"team\":" + (size == 6 ? j % 2 : j));
                }
            }
            Phone extra = new Phone();
            extra.game.join(code, SocketFactory.getDefault());
            extra.expect("error", "Room full");
            host.game.start();
            for (Phone p : players) p.expect("start");
            players.get(1).game.tag();
            players.get(1).game.tag(); // Cooldown.
            for (int i=0;i<size;i++)
                players.get(i).expect("score", (size == 6 ? i%2 == 1 : i == 1) ? "\"me\":1" : "\"them\":1");
            if(size==6) {
                for(int round=0; round<5; round++){
                    if (round>0) Thread.sleep(680);
                    for(int id=0;id<6;id+=2){
                        players.get(id).game.tag();
                        int score = round*3 + id/2 + 1;
                        for(int i=0;i<6;i++) players.get(i).expect(score==15?"end":"score",
                                (i%2==0?"\"me\":" : "\"them\":")+score);
                    }
                }
            } else {
                players.get(1).game.close();
                for (int i=0;i<size;i++) if(i!=1) players.get(i).expect("left");
            }
            System.out.println("PASS: "+size+" player LAN match.");
        } finally {
            for(Phone p : players) p.game.close();
        }
    }

    public static void main(String[] args) throws Exception {
        Phone bad = new Phone();
        bad.game.join("bad code", SocketFactory.getDefault());
        bad.expect("error","Invalid LAN code");
        for(NetworkInterface iface: Collections.list(NetworkInterface.getNetworkInterfaces()))
            for(InetAddress address: Collections.list(iface.getInetAddresses()))
                if(address.isSiteLocalAddress() && address.getAddress().length==4){
                    for(int size:new int[]{2,3,4,6}) check(address,size);
                    return;
                }
        throw new AssertionError("Connect to a private IPv4 network to run this test.");
    }
}
